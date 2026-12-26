export type PreviewKind = "html" | "svg" | "mermaid";

const LANGUAGE_KINDS: Record<string, PreviewKind> = {
  html: "html",
  htm: "html",
  svg: "svg",
  mermaid: "mermaid",
};

/** What a code block can be previewed as; models often label SVG as XML. */
export const getPreviewKind = (language: string, code: string): PreviewKind | undefined => {
  const name = language.toLowerCase();
  if (name === "xml") {
    return /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(code) ? "svg" : undefined;
  }
  return LANGUAGE_KINDS[name];
};

// A `srcdoc` page resolves URLs against the app's own address, so a "#section" link would load
// the app inside the preview without this.
const BASE = '<base href="about:srcdoc">';
const HEAD_ANCHORS = [/<head(\s[^>]*)?>/i, /<html(\s[^>]*)?>/i, /^\s*<!doctype[^>]*>/i];

const SVG_STYLE =
  "html,body{height:100%;margin:0}body{display:grid;place-items:center}svg{max-width:100%;max-height:100%}";

/** The document a sandboxed frame shows for an HTML or SVG code block. */
export const createPreviewDocument = (kind: "html" | "svg", code: string): string => {
  if (kind === "svg") {
    return `<!doctype html><meta charset="utf-8">${BASE}<style>${SVG_STYLE}</style>${code}`;
  }
  if (/<base\s/i.test(code)) {
    return code;
  }
  for (const anchor of HEAD_ANCHORS) {
    const match = anchor.exec(code);
    if (match) {
      const end = match.index + match[0].length;
      return `${code.slice(0, end)}${BASE}${code.slice(end)}`;
    }
  }
  return `<!doctype html>${BASE}${code}`;
};
