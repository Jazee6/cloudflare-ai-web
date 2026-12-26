import { type FileUIPart, generateId, type UIMessage } from "ai";
import Dexie from "dexie";
import { type ContextAttachmentData, createContextAttachmentPart } from "@/lib/context-attachments";
import { db, type Session, type StoredMessage } from "@/lib/db";

export const CONVERSATION_HISTORY_LOAD_LIMIT = 100;
export const SESSIONS_PAGE_SIZE = 100;
export const MAX_SESSION_NAME_LENGTH = 200;
const SESSION_NAME_LENGTH = 20;

const loadNewestMessages = async (sessionId: string, limit: number): Promise<StoredMessage[]> => {
  const newestFirst = await db.message
    .where("[sessionId+createdAt]")
    .between([sessionId, Dexie.minKey], [sessionId, Dexie.maxKey])
    .reverse()
    .limit(limit)
    .toArray();
  return newestFirst.reverse();
};

const getSessionName = (message: UIMessage) =>
  message.parts.find((part) => part.type === "text")?.text.slice(0, SESSION_NAME_LENGTH) ??
  "New chat";

export const createUserMessage = (
  text: string,
  files: FileUIPart[] = [],
  attachments: ContextAttachmentData[] = [],
): UIMessage => ({
  id: generateId(),
  role: "user",
  parts: [...files, ...attachments.map(createContextAttachmentPart), { type: "text", text }],
});

/** Starts a Conversation History with its first user message and returns the session id. */
export const createConversation = async (firstMessage: UIMessage): Promise<string> => {
  const sessionId = crypto.randomUUID();
  const now = new Date();
  await db.transaction("rw", db.session, db.message, async () => {
    await db.session.add({ id: sessionId, name: getSessionName(firstMessage), updatedAt: now });
    await db.message.add({ ...firstMessage, sessionId, createdAt: now });
  });
  return sessionId;
};

export const appendConversationMessage = async (sessionId: string, message: UIMessage) => {
  const now = new Date();
  await db.transaction("rw", db.session, db.message, async () => {
    await db.message.add({ ...message, sessionId, createdAt: now });
    await db.session.update(sessionId, { updatedAt: now });
  });
};

/** Every stored message of a conversation, or those since a given time, oldest first. */
export const messagesInOrder = (
  sessionId: string,
  from: Date | typeof Dexie.minKey = Dexie.minKey,
) =>
  db.message
    .where("[sessionId+createdAt]")
    .between([sessionId, from], [sessionId, Dexie.maxKey])
    .toArray();

/** Completes a Prompt Edit of the latest prompt: it takes the new parts and loses its response. */
export const replaceLatestPrompt = async (sessionId: string, prompt: UIMessage) => {
  await db.transaction("rw", db.session, db.message, async () => {
    const stored = await db.message.get(prompt.id);
    if (!stored || stored.sessionId !== sessionId) {
      throw new Error("The edited prompt is not in this conversation.");
    }
    const following = await messagesInOrder(sessionId, stored.createdAt);
    const index = following.findIndex((message) => message.id === prompt.id);
    await db.message.bulkDelete(following.slice(index + 1).map((message) => message.id));
    await db.message.update(prompt.id, { parts: prompt.parts });
    await db.session.update(sessionId, { updatedAt: new Date() });
  });
};

/**
 * Creates a Fork and returns its session id. It copies the messages up to and including
 * `throughId`, or those before `prompt`, which then ends the Fork in its edited form. The whole
 * stored history is copied, not only the part the page has loaded.
 */
export const forkConversation = async (
  sessionId: string,
  point: { throughId: string } | { prompt: UIMessage },
): Promise<string> => {
  const forkId = crypto.randomUUID();
  await db.transaction("rw", db.session, db.message, async () => {
    const session = await db.session.get(sessionId);
    const history = await messagesInOrder(sessionId);
    const pointId = "prompt" in point ? point.prompt.id : point.throughId;
    const index = history.findIndex((message) => message.id === pointId);
    if (!session || index === -1) {
      throw new Error("The message to fork from is not in this conversation.");
    }

    const now = new Date();
    const messages: StoredMessage[] = [
      ...history.slice(0, "prompt" in point ? index : index + 1),
      ...("prompt" in point ? [{ ...point.prompt, sessionId, createdAt: now }] : []),
    ];
    let previous = Number.NEGATIVE_INFINITY;
    const copies = messages.map((message) => {
      // Messages with the same time are ordered by id, and copies get new ids.
      previous = Math.max(previous + 1, message.createdAt.getTime());
      return {
        ...message,
        id: generateId(),
        sessionId: forkId,
        createdAt: new Date(previous),
      };
    });
    await db.session.add({ id: forkId, name: session.name, updatedAt: now });
    await db.message.bulkAdd(copies);
  });
  return forkId;
};

/** Completes a Retry: the new response takes the place of the one it was retried from. */
export const replaceConversationResponse = async (
  sessionId: string,
  replacedId: string,
  message: UIMessage,
) => {
  const now = new Date();
  await db.transaction("rw", db.session, db.message, async () => {
    await db.message.delete(replacedId);
    await db.message.add({ ...message, sessionId, createdAt: now });
    await db.session.update(sessionId, { updatedAt: now });
  });
};

export const loadConversationHistory = (sessionId: string) =>
  loadNewestMessages(sessionId, CONVERSATION_HISTORY_LOAD_LIMIT);

export interface SessionList {
  /** Every pinned session, most recently updated first. */
  pinned: Session[];
  /** The most recently updated sessions that are not pinned. */
  recent: Session[];
  hasMore: boolean;
}

export const listSessions = async (limit = SESSIONS_PAGE_SIZE): Promise<SessionList> => {
  const [pinned, recent] = await Promise.all([
    db.session.orderBy("pinnedAt").toArray(),
    db.session
      .orderBy("updatedAt")
      .reverse()
      .filter((session) => !session.pinnedAt)
      .limit(limit + 1)
      .toArray(),
  ]);
  return {
    pinned: pinned.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    recent: recent.slice(0, limit),
    hasMore: recent.length > limit,
  };
};

export const renameConversation = async (sessionId: string, name: string) => {
  await db.session.update(sessionId, { name: name.trim().slice(0, MAX_SESSION_NAME_LENGTH) });
};

export const setConversationPinned = async (sessionId: string, pinned: boolean) => {
  // Setting undefined removes the property, and with it the session from the index.
  await db.session.update(sessionId, { pinnedAt: pinned ? new Date() : undefined });
};

export const deleteConversation = async (sessionId: string) => {
  await db.transaction("rw", db.session, db.message, async () => {
    await db.session.delete(sessionId);
    await db.message.where("sessionId").equals(sessionId).delete();
  });
};

export interface LocalStorageStats {
  sessionCount: number;
  messageCount: number;
}

export const getStorageStats = async (): Promise<LocalStorageStats> => {
  const [sessionCount, messageCount] = await Promise.all([db.session.count(), db.message.count()]);
  return { sessionCount, messageCount };
};

/** Deletes every Conversation History session and message. */
export const clearAllConversations = async () => {
  await db.transaction("rw", db.session, db.message, async () => {
    await db.session.clear();
    await db.message.clear();
  });
};
