import { expect, test } from "bun:test";
import { createPreviewDocument, getPreviewKind } from "@/lib/code-preview";

test("getPreviewKind recognizes previewable languages and SVG labeled as XML", () => {
  expect(getPreviewKind("HTML", "<p>hi</p>")).toBe("html");
  expect(getPreviewKind("svg", "<svg></svg>")).toBe("svg");
  expect(getPreviewKind("mermaid", "graph TD")).toBe("mermaid");
  expect(getPreviewKind("xml", '<?xml version="1.0"?>\n<svg viewBox="0 0 1 1"></svg>')).toBe("svg");
  expect(getPreviewKind("xml", "<feed></feed>")).toBeUndefined();
  expect(getPreviewKind("ts", "const a = 1")).toBeUndefined();
  expect(getPreviewKind("", "<svg></svg>")).toBeUndefined();
});

test("createPreviewDocument keeps in-page links inside the preview", () => {
  const base = '<base href="about:srcdoc">';
  const html = (code: string) => createPreviewDocument("html", code);

  expect(html("<!doctype html><html><head><title>x</title></head></html>")).toBe(
    `<!doctype html><html><head>${base}<title>x</title></head></html>`,
  );
  expect(html('<html lang="en"><body><header>x</header></body></html>')).toBe(
    `<html lang="en">${base}<body><header>x</header></body></html>`,
  );
  expect(html("<!DOCTYPE html>\n<p>x</p>")).toBe(`<!DOCTYPE html>${base}\n<p>x</p>`);
  expect(html("<header>x</header>")).toBe(`<!doctype html>${base}<header>x</header>`);
  expect(html('<base href="https://example.com/"><p>x</p>')).not.toContain(base);
});

test("createPreviewDocument wraps SVG in a page", () => {
  const document = createPreviewDocument("svg", "<svg></svg>");
  expect(document).toStartWith("<!doctype html>");
  expect(document).toEndWith("<svg></svg>");
});
