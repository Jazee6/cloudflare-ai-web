import { expect, test } from "bun:test";
import type { UIMessage } from "ai";
import { formatConversationMarkdown, getMarkdownFilename } from "@/lib/conversation-markdown";
import { createUserMessage } from "@/lib/conversation-store";
import { appError } from "@/lib/error-codes";
import { createFailedResponse } from "@/lib/failed-response";

const labels = {
  you: "You",
  assistant: "Assistant",
  image: "Image",
  attachment: "Attachment",
  sources: "Sources",
};

test("a conversation becomes prompts and responses with models and sources", () => {
  const prompt = createUserMessage(
    "What is this?",
    [
      {
        type: "file",
        filename: "cat.png",
        mediaType: "image/png",
        url: "data:image/png;base64,AA==",
      },
    ],
    [
      {
        id: "att",
        kind: "webpage",
        title: "A page",
        sourceUrl: "https://example.com/a",
        mediaType: "text/html",
        method: "to-markdown",
        content: "secret body",
        originalChars: 11,
        truncated: false,
      },
    ],
  );
  const response: UIMessage = {
    id: "r",
    role: "assistant",
    parts: [
      { type: "reasoning", text: "hidden thoughts" },
      { type: "text", text: "A **cat**." },
    ],
    metadata: {
      modelName: "Llama",
      citations: [
        { id: "1", source: "cats.md", excerpt: "…" },
        { id: "2", source: "cats.md", excerpt: "…" },
      ],
    },
  };

  expect(formatConversationMarkdown("Cats\n& dogs", [prompt, response], labels)).toBe(`# Cats & dogs

## You

> Image: cat.png

> Attachment: [A page](<https://example.com/a>)

What is this?

## Llama

A **cat**.

**Sources**

- cats.md
`);
});

test("generated images are named and Failed Responses left out", () => {
  const markdown = formatConversationMarkdown(
    "Art",
    [
      createUserMessage("draw"),
      createFailedResponse(appError("networkError")),
      createUserMessage("again"),
      {
        id: "i",
        role: "assistant",
        parts: [{ type: "data-images", data: { images: [new Blob(["x"])] } }],
        metadata: { modelId: "@cf/flux", modelName: "Flux", params: {} },
      },
    ],
    labels,
  );

  expect(markdown).toBe("# Art\n\n## You\n\ndraw\n\n## You\n\nagain\n\n## Flux\n\n> Image\n");
});

test("getMarkdownFilename removes characters file systems reject", () => {
  expect(getMarkdownFilename("a/b: c?")).toBe("a b c.md");
  expect(getMarkdownFilename("../..")).toBe("conversation.md");
  expect(getMarkdownFilename("???")).toBe("conversation.md");
});
