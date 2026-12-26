import Dexie from "dexie";
import { db, type Session, type StoredMessage } from "@/lib/db";

export const SEARCH_RESULT_LIMIT = 50;
const SNIPPET_CHARS_BEFORE = 24;
const SNIPPET_CHARS_AFTER = 80;

/** The matching text of a message with a little of what surrounds it. */
export interface SearchSnippet {
  before: string;
  match: string;
  after: string;
}

export interface ConversationSearchResult {
  session: Session;
  /** Where a message matched; absent when the conversation's name did. */
  snippet?: SearchSnippet;
}

const collapseWhitespace = (text: string) => text.replaceAll(/\s+/g, " ").trim();

export const createSnippet = (text: string, query: string): SearchSnippet | undefined => {
  const content = collapseWhitespace(text);
  const index = content.toLowerCase().indexOf(query);
  if (index === -1) {
    return undefined;
  }
  const start = Math.max(0, index - SNIPPET_CHARS_BEFORE);
  const end = index + query.length;
  return {
    before: `${start > 0 ? "…" : ""}${content.slice(start, index)}`,
    match: content.slice(index, end),
    after: content.slice(end, end + SNIPPET_CHARS_AFTER),
  };
};

/** Only what was written counts: not reasoning, tool calls or Context Attachments. */
const findInMessages = (messages: StoredMessage[], query: string) => {
  for (const message of messages) {
    for (const part of message.parts) {
      const snippet = part.type === "text" ? createSnippet(part.text, query) : undefined;
      if (snippet) {
        return snippet;
      }
    }
  }
  return undefined;
};

/**
 * Finds conversations whose name or messages contain the query, most recently updated first.
 * Messages are read one conversation at a time so stored images never pile up in memory. An empty
 * query lists the most recent conversations.
 */
export const searchConversations = async (
  query: string,
  { limit = SEARCH_RESULT_LIMIT, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<ConversationSearchResult[]> => {
  const needle = collapseWhitespace(query).toLowerCase();
  const byNewest = db.session.orderBy("updatedAt").reverse();
  if (!needle) {
    return (await byNewest.limit(limit).toArray()).map((session) => ({ session }));
  }

  const results: ConversationSearchResult[] = [];
  for (const session of await byNewest.toArray()) {
    if (signal?.aborted || results.length >= limit) {
      break;
    }
    if (collapseWhitespace(session.name).toLowerCase().includes(needle)) {
      results.push({ session });
      continue;
    }
    const messages = await db.message
      .where("[sessionId+createdAt]")
      .between([session.id, Dexie.minKey], [session.id, Dexie.maxKey])
      .reverse()
      .toArray();
    const snippet = findInMessages(messages, needle);
    if (snippet) {
      results.push({ session, snippet });
    }
  }
  return results;
};
