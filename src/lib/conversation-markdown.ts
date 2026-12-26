import type { UIMessage } from "ai";
import { isContextAttachmentPart } from "@/lib/context-attachments";
import { messagesInOrder } from "@/lib/conversation-store";
import { db } from "@/lib/db";
import { isFailedResponse } from "@/lib/failed-response";
import { getImageEntryMetadata } from "@/lib/image-models";
import { getImageBlobs } from "@/lib/image-turn";
import { getResponseMetadata } from "@/lib/response-metadata";

/** Text of the exported file that is not part of the conversation, in the Interface Language. */
export interface MarkdownExportLabels {
  you: string;
  assistant: string;
  image: string;
  attachment: string;
  sources: string;
}

const oneLine = (text: string) => text.replaceAll(/\s+/g, " ").trim();

const formatPart = (
  part: UIMessage["parts"][number],
  labels: MarkdownExportLabels,
): string | undefined => {
  if (part.type === "text") {
    return part.text.trim();
  }
  if (isContextAttachmentPart(part)) {
    const { title, sourceUrl } = part.data;
    const name = oneLine(title);
    return `> ${labels.attachment}: ${sourceUrl ? `[${name}](<${sourceUrl}>)` : name}`;
  }
  if (part.type === "file" && part.mediaType.startsWith("image/")) {
    return `> ${labels.image}${part.filename ? `: ${oneLine(part.filename)}` : ""}`;
  }
  return undefined;
};

const formatMessage = (message: UIMessage, labels: MarkdownExportLabels) => {
  const metadata = getResponseMetadata(message);
  const modelName = getImageEntryMetadata(message)?.modelName ?? metadata?.modelName;
  const storedImages = [
    ...getImageBlobs(message, "data-reference-images"),
    ...getImageBlobs(message, "data-images"),
  ];
  const sources = [...new Set(metadata?.citations?.map(({ source }) => `- ${oneLine(source)}`))];
  const blocks = [
    ...storedImages.map(() => `> ${labels.image}`),
    ...message.parts.map((part) => formatPart(part, labels)),
    sources.length > 0 ? `**${labels.sources}**\n\n${sources.join("\n")}` : undefined,
  ].filter(Boolean);
  if (blocks.length === 0) {
    return undefined;
  }
  const heading = message.role === "user" ? labels.you : (modelName ?? labels.assistant);
  return [`## ${heading}`, ...blocks].join("\n\n");
};

/**
 * A conversation as a readable document: prompts, responses, the models that wrote them and their
 * Citations. Reasoning, tool calls and Failed Responses are left out, and images are only named.
 */
export const formatConversationMarkdown = (
  name: string,
  messages: UIMessage[],
  labels: MarkdownExportLabels,
) =>
  `${[
    `# ${oneLine(name)}`,
    ...messages
      .filter((message) => !isFailedResponse(message))
      .map((message) => formatMessage(message, labels))
      .filter(Boolean),
  ].join("\n\n")}\n`;

/** The conversation's name without the characters file systems reject. */
export const getMarkdownFilename = (name: string) =>
  `${oneLine(name.replaceAll(/[\\/:*?"<>|\p{Cc}]/gu, " ")).replace(/^[.\s]+/, "") || "conversation"}.md`;

export const exportConversationMarkdown = async (
  sessionId: string,
  labels: MarkdownExportLabels,
) => {
  const session = await db.session.get(sessionId);
  if (!session) {
    throw new Error("The conversation no longer exists.");
  }
  return {
    filename: getMarkdownFilename(session.name),
    content: formatConversationMarkdown(session.name, await messagesInOrder(sessionId), labels),
  };
};
