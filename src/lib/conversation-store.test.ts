import { afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import Dexie from "dexie";
import {
  appendConversationMessage,
  CONVERSATION_HISTORY_LOAD_LIMIT,
  createConversation,
  createUserMessage,
  deleteConversation,
  forkConversation,
  listSessions,
  loadConversationHistory,
  renameConversation,
  replaceConversationResponse,
  replaceLatestPrompt,
  SESSIONS_PAGE_SIZE,
  setConversationPinned,
} from "@/lib/conversation-store";
import { db, type StoredMessage } from "@/lib/db";
import { withPromptText } from "@/lib/image-turn";

const textOf = (message: StoredMessage) => message.parts.find((part) => part.type === "text")?.text;

const storedMessage = (sessionId: string, index: number): StoredMessage => ({
  // Random ids so primary-key order differs from creation order.
  id: crypto.randomUUID(),
  role: "user",
  parts: [{ type: "text", text: `message ${index}` }],
  sessionId,
  createdAt: new Date(Date.UTC(2026, 0, 1) + index * 1000),
});

beforeAll(async () => {
  // Seed a version 2 database so the first store access exercises the v3 upgrade. Test files
  // share one IndexedDB, so start from a fresh database.
  db.close();
  await Dexie.delete("CF_AI_DB");
  const legacy = new Dexie("CF_AI_DB");
  legacy.version(2).stores({
    session: "&id, name, updatedAt",
    message: "&id, sessionId, role, metadata, parts, createdAt",
  });
  await legacy.table("session").add({ id: "legacy", name: "legacy", updatedAt: new Date() });
  await legacy.table("message").bulkAdd([storedMessage("legacy", 2), storedMessage("legacy", 1)]);
  legacy.close();
  await db.open();
});

// Entries written within the same millisecond share a timestamp, so tests that write in a
// row step the clock to keep creation order unambiguous.
let clock = Date.UTC(2026, 0, 1);
const tick = () => setSystemTime((clock += 1000));

afterEach(async () => {
  setSystemTime();
  await Promise.all([db.session.clear(), db.message.clear()]);
});

test("upgrading from v2 keeps Conversation History and orders it by creation time", async () => {
  const history = await loadConversationHistory("legacy");

  expect(db.verno).toBe(6);
  expect(history.map(textOf)).toEqual(["message 1", "message 2"]);
});

test("loadConversationHistory returns the newest messages in chronological order", async () => {
  const total = CONVERSATION_HISTORY_LOAD_LIMIT + 5;
  await db.message.bulkAdd(Array.from({ length: total }, (_, index) => storedMessage("s1", index)));
  await db.message.add(storedMessage("other", total + 1));

  const history = await loadConversationHistory("s1");

  expect(history).toHaveLength(CONVERSATION_HISTORY_LOAD_LIMIT);
  expect(textOf(history[0])).toBe("message 5");
  expect(textOf(history.at(-1)!)).toBe(`message ${total - 1}`);
});

test("createConversation stores the first message and names the session from its text", async () => {
  const first = createUserMessage("Explain IndexedDB compound indexes please");
  const sessionId = await createConversation(first);

  const [session] = (await listSessions()).recent;
  expect(session).toMatchObject({ id: sessionId, name: "Explain IndexedDB co" });
  expect((await loadConversationHistory(sessionId)).map((message) => message.id)).toEqual([
    first.id,
  ]);
});

test("appendConversationMessage keeps the message id and bumps the session", async () => {
  tick();
  const sessionId = await createConversation(createUserMessage("hello"));
  await db.session.update(sessionId, { updatedAt: new Date(0) });
  tick();

  const reply = { id: "reply-1", role: "assistant" as const, parts: [] };
  await appendConversationMessage(sessionId, reply);

  expect((await loadConversationHistory(sessionId)).at(-1)?.id).toBe("reply-1");
  expect((await db.session.get(sessionId))?.updatedAt.getTime()).toBeGreaterThan(0);
});

test("listSessions returns the most recently updated sessions first, one page at a time", async () => {
  const total = SESSIONS_PAGE_SIZE + 5;
  await db.session.bulkAdd(
    Array.from({ length: total }, (_, index) => ({
      id: crypto.randomUUID(),
      name: `session ${index}`,
      updatedAt: new Date(index * 1000),
    })),
  );

  const firstPage = await listSessions();
  expect(firstPage.recent).toHaveLength(SESSIONS_PAGE_SIZE);
  expect(firstPage.recent[0].name).toBe(`session ${total - 1}`);
  expect(firstPage.recent.at(-1)?.name).toBe("session 5");
  expect(firstPage.hasMore).toBe(true);

  const secondPage = await listSessions(SESSIONS_PAGE_SIZE * 2);
  expect(secondPage.recent).toHaveLength(total);
  expect(secondPage.hasMore).toBe(false);
});

test("pinned sessions are listed apart from the page of recent ones", async () => {
  tick();
  const old = await createConversation(createUserMessage("old"));
  tick();
  const recent = await createConversation(createUserMessage("recent"));
  const updatedAt = (await db.session.get(old))?.updatedAt;

  await setConversationPinned(old, true);
  const pinned = await listSessions(1);
  expect(pinned.pinned.map((session) => session.id)).toEqual([old]);
  expect(pinned.recent.map((session) => session.id)).toEqual([recent]);
  expect(pinned.hasMore).toBe(false);
  expect(pinned.pinned[0].updatedAt).toEqual(updatedAt!);

  await setConversationPinned(old, false);
  const unpinned = await listSessions();
  expect(unpinned.pinned).toEqual([]);
  expect(unpinned.recent.map((session) => session.id)).toEqual([recent, old]);
});

test("renameConversation keeps the session's place in the list", async () => {
  const sessionId = await createConversation(createUserMessage("hello"));
  const before = await db.session.get(sessionId);

  await renameConversation(sessionId, "  Notes  ");

  expect(await db.session.get(sessionId)).toEqual({ ...before!, name: "Notes" });
});

test("deleteConversation removes only that session and its messages", async () => {
  const keep = await createConversation(createUserMessage("keep"));
  const remove = await createConversation(createUserMessage("remove"));

  await deleteConversation(remove);

  expect((await listSessions()).recent.map((session) => session.id)).toEqual([keep]);
  expect(await loadConversationHistory(remove)).toEqual([]);
  expect(await loadConversationHistory(keep)).toHaveLength(1);
});

test("replaceConversationResponse swaps the retried response for the new one", async () => {
  tick();
  const sessionId = await createConversation(createUserMessage("hello"));
  tick();
  await appendConversationMessage(sessionId, { id: "old", role: "assistant", parts: [] });
  tick();

  await replaceConversationResponse(sessionId, "old", {
    id: "new",
    role: "assistant",
    parts: [{ type: "text", text: "retried" }],
  });

  const history = await loadConversationHistory(sessionId);
  expect(history.map((message) => message.id).slice(1)).toEqual(["new"]);
  expect(textOf(history[1])).toBe("retried");
});

test("createUserMessage persists Context Attachments alongside text", async () => {
  const first = createUserMessage(
    "Summarize this doc",
    [],
    [
      {
        id: "att-1",
        kind: "document",
        title: "notes.md",
        mediaType: "text/markdown",
        method: "plain-text",
        content: "# Notes",
        originalChars: 7,
        truncated: false,
      },
    ],
  );

  const sessionId = await createConversation(first);
  const history = await loadConversationHistory(sessionId);
  expect(history[0].parts).toHaveLength(2);
  expect(history[0].parts[0]).toMatchObject({
    type: "data-context-attachment",
    data: { title: "notes.md" },
  });
});

/** A conversation of `turns` prompts and responses, one second apart. */
const createTurns = async (turns: number) => {
  tick();
  const sessionId = await createConversation({ ...createUserMessage("prompt 0"), id: "p0" });
  for (let turn = 0; turn < turns; turn++) {
    if (turn > 0) {
      tick();
      await appendConversationMessage(sessionId, {
        ...createUserMessage(`prompt ${turn}`),
        id: `p${turn}`,
      });
    }
    tick();
    await appendConversationMessage(sessionId, {
      id: `r${turn}`,
      role: "assistant",
      parts: [{ type: "text", text: `response ${turn}` }],
      metadata: { modelName: "Test" },
    });
  }
  tick();
  return sessionId;
};

test("replaceLatestPrompt rewords the prompt and drops its response", async () => {
  const sessionId = await createTurns(2);
  const prompt = (await loadConversationHistory(sessionId))[2];

  await replaceLatestPrompt(sessionId, withPromptText(prompt, "reworded"));

  const history = await loadConversationHistory(sessionId);
  expect(history.map((message) => message.id)).toEqual(["p0", "r0", "p1"]);
  expect(textOf(history[2])).toBe("reworded");
  expect(history[2].createdAt).toEqual(prompt.createdAt);
});

test("replaceLatestPrompt rejects a prompt of another conversation", async () => {
  await createTurns(1);
  const [prompt] = await db.message.where("id").equals("p0").toArray();

  await expect(replaceLatestPrompt("elsewhere", prompt)).rejects.toThrow();
  expect(await db.message.count()).toBe(2);
});

test("a Fork copies the messages through a response and leaves the original alone", async () => {
  const sessionId = await createTurns(3);
  await setConversationPinned(sessionId, true);
  const original = await loadConversationHistory(sessionId);

  const forkId = await forkConversation(sessionId, { throughId: "r1" });

  const fork = await loadConversationHistory(forkId);
  expect(fork.map(textOf)).toEqual(["prompt 0", "response 0", "prompt 1", "response 1"]);
  expect(fork[1].metadata).toEqual({ modelName: "Test" });
  expect(fork.some((message) => original.some(({ id }) => id === message.id))).toBe(false);
  expect(await loadConversationHistory(sessionId)).toEqual(original);
  const session = await db.session.get(forkId);
  expect(session?.name).toBe("prompt 0");
  expect(session).not.toHaveProperty("pinnedAt");
});

test("editing an earlier prompt forks before it and ends with the edited prompt", async () => {
  const sessionId = await createTurns(3);
  const prompt = (await loadConversationHistory(sessionId))[2];

  const forkId = await forkConversation(sessionId, { prompt: withPromptText(prompt, "reworded") });

  const fork = await loadConversationHistory(forkId);
  expect(fork.map(textOf)).toEqual(["prompt 0", "response 0", "reworded"]);
  expect(await loadConversationHistory(sessionId)).toHaveLength(6);
});

test("a Fork keeps the order of messages that share a time", async () => {
  const createdAt = new Date(Date.UTC(2026, 0, 1));
  await db.session.add({ id: "same", name: "same", updatedAt: createdAt });
  await db.message.bulkAdd(
    Array.from({ length: 20 }, (_, index) => ({
      ...storedMessage("same", index),
      id: `m${String(index).padStart(2, "0")}`,
      createdAt,
    })),
  );

  const forkId = await forkConversation("same", { throughId: "m19" });

  expect((await loadConversationHistory(forkId)).map(textOf)).toEqual(
    Array.from({ length: 20 }, (_, index) => `message ${index}`),
  );
});

test("forkConversation rejects an unknown message without creating a session", async () => {
  const sessionId = await createTurns(1);

  await expect(forkConversation(sessionId, { throughId: "missing" })).rejects.toThrow();
  expect(await db.session.count()).toBe(1);
});
