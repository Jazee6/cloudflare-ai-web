import { useEffect, useId, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/hooks/use-i18n";
import { useIsDark } from "@/hooks/use-is-dark";
import { createPreviewDocument, type PreviewKind } from "@/lib/code-preview";

/**
 * Mermaid is several megabytes, so it loads with the first diagram, and only in the browser: the
 * server build must not carry it.
 */
const loadMermaid = async () => {
  if (import.meta.env.SSR) {
    throw new Error("Mermaid renders only in the browser.");
  }
  return (await import("@streamdown/mermaid")).mermaid;
};

const MermaidPreview = ({ code, onError }: { code: string; onError: () => void }) => {
  const id = `mermaid-${useId().replaceAll(/[^\w-]/g, "")}`;
  const isDark = useIsDark();
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) =>
        mermaid
          .getMermaid({
            theme: isDark ? "dark" : "default",
            fontFamily: getComputedStyle(document.body).fontFamily,
          })
          .render(id, code),
      )
      .then((result) => {
        if (!cancelled) {
          setSvg(result.svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          onError();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, code, isDark, onError]);

  if (svg === null) {
    return (
      <div className="flex h-24 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  return (
    <div
      className="flex size-full items-center justify-center overflow-auto p-3 [&>svg]:h-auto"
      // Mermaid's strict security level sanitizes the diagram and disables scripts in it.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

/**
 * Shows a code block's result. HTML and SVG run in a frame with an opaque origin: scripts work,
 * but conversations, keys and the Access Session are out of their reach.
 */
const CodePreview = ({
  kind,
  code,
  onError,
}: {
  kind: PreviewKind;
  code: string;
  /** Called when the code cannot be rendered. */
  onError: () => void;
}) => {
  const { t } = useI18n();
  if (kind === "mermaid") {
    return <MermaidPreview code={code} onError={onError} />;
  }
  return (
    <iframe
      title={t("codeBlock.preview")}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={createPreviewDocument(kind, code)}
      // Pages assume a white canvas unless they style their own.
      className="block size-full bg-white scheme-light"
    />
  );
};

export default CodePreview;
