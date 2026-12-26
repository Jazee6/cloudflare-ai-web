import { afterEach, expect, test } from "bun:test";
import { createSnippet, searchConversations } from "@/lib/conversation-search";
import { db, type StoredMessage } from "@/lib/db";

afterEach(async () => {
  await Promise.all([db.session.clear(), db.message.clear()]);
});

const addSession = async (id: string, name: string, parts: StoredMessage["parts"] = []) => {
  const index = await db.session.count();
  const updatedAt = new Date(Date.UTC(2026, 0, 1) + index * 1000);
  await db.session.add({ id, name, updatedAt });
  await db.message.add({
    id: `${id}-message`,
    role: "assistant",
    parts,
    sessionId: id,
    createdAt: updatedAt,
  });
};

test("searchConversations matches names and message text, newest first", async () => {
  await addSession("name", "Kyoto trip");
  await addSession("text", "Travel", [{ type: "text", text: "Take the train to\nKYOTO station" }]);
  await addSession("other", "Recipes", [{ type: "text", text: "Boil water" }]);

  const results = await searchConversations("  to kyoto ");
  expect(results.map(({ session }) => session.id)).toEqual(["text"]);

  const both = await searchConversations("kyoto");
  expect(both.map(({ session }) => session.id)).toEqual(["text", "name"]);
  expect(both[0].snippet).toEqual({
    before: "Take the train to ",
    match: "KYOTO",
    after: " station",
  });
  expect(both[1].snippet).toBeUndefined();
});

test("searchConversations ignores reasoning and Context Attachments", async () => {
  await addSession("hidden", "Chat", [
    { type: "reasoning", text: "needle" },
    { type: "data-context-attachment", data: { content: "needle", title: "needle" } },
  ]);

  expect(await searchConversations("needle")).toEqual([]);
});

test("an empty query lists recent conversations up to the limit", async () => {
  await addSession("a", "A");
  await addSession("b", "B");
  await addSession("c", "C");

  const results = await searchConversations(" ", { limit: 2 });
  expect(results.map(({ session }) => session.id)).toEqual(["c", "b"]);
});

test("createSnippet shortens long text around the match", () => {
  const snippet = createSnippet(`${"a".repeat(100)}needle${"b".repeat(200)}`, "needle");

  expect(snippet?.before).toBe(`…${"a".repeat(24)}`);
  expect(snippet?.match).toBe("needle");
  expect(snippet?.after).toBe("b".repeat(80));
});
