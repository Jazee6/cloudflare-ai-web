import { cjk } from "@streamdown/cjk";
import { math } from "@streamdown/math";
import { CodeIcon, EyeIcon, Maximize2Icon } from "lucide-react";
import { type ComponentProps, useCallback, useState } from "react";
import { type ExtraProps, Streamdown, useIsCodeFenceIncomplete } from "streamdown";
import "streamdown/styles.css";
import CodePreview from "@/components/code-preview";
import MessageAction from "@/components/message-action";
import ZoomableImage from "@/components/zoomable-image";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { useI18n } from "@/hooks/use-i18n";
import { getPreviewKind } from "@/lib/code-preview";
import { cn } from "@/lib/utils";

const MarkdownImage = (imageProps: ComponentProps<"img"> & ExtraProps) => {
  const { className, node: _node, ...props } = imageProps;

  return (
    <ZoomableImage>
      <img {...props} className={cn("h-auto max-w-full rounded-md", className)} />
    </ZoomableImage>
  );
};

const MarkdownCodeBlock = ({ code, language }: { code: string; language: string }) => {
  const { t } = useI18n();
  // True while the closing fence has not arrived yet.
  const incomplete = useIsCodeFenceIncomplete();
  const lines = useHighlightedCode(code, language);
  const [chosenView, setChosenView] = useState<"code" | "preview">();
  const [fullscreen, setFullscreen] = useState(false);
  const [failed, setFailed] = useState(false);
  const onPreviewError = useCallback(() => {
    setFailed(true);
    setFullscreen(false);
  }, []);
  const previewKind = incomplete || failed ? undefined : getPreviewKind(language, code);
  // Diagrams are unreadable as code, while a page only runs when the reader asks for it.
  const view = chosenView ?? (previewKind === "mermaid" ? "preview" : "code");
  const previewing = previewKind !== undefined && view === "preview";

  return (
    <CodeBlock>
      <CodeBlockHeader>
        <CodeBlockTitle>{language || "text"}</CodeBlockTitle>
        <CodeBlockActions>
          {previewing && (
            <MessageAction
              size="icon-xs"
              label={t("codeBlock.fullscreen")}
              onClick={() => setFullscreen(true)}
            >
              <Maximize2Icon />
            </MessageAction>
          )}
          {previewKind && (
            <MessageAction
              size="icon-xs"
              label={previewing ? t("codeBlock.code") : t("codeBlock.preview")}
              onClick={() => setChosenView(previewing ? "code" : "preview")}
            >
              {previewing ? <CodeIcon /> : <EyeIcon />}
            </MessageAction>
          )}
          <CodeBlockCopyButton value={code} disabled={incomplete} />
        </CodeBlockActions>
      </CodeBlockHeader>
      {previewing ? (
        <div className={cn("mt-2 border-t", previewKind !== "mermaid" && "h-96")}>
          {/* Only one copy runs at a time, so a page never plays twice. */}
          {!(fullscreen && previewKind !== "mermaid") && (
            <CodePreview kind={previewKind} code={code} onError={onPreviewError} />
          )}
        </div>
      ) : (
        <CodeBlockContent>
          {lines.map((line, index) => (
            <CodeBlockLine key={index}>{line}</CodeBlockLine>
          ))}
        </CodeBlockContent>
      )}
      {previewing && (
        <Dialog open={fullscreen} onOpenChange={setFullscreen}>
          <DialogContent className="flex h-[92dvh] flex-col sm:max-w-[94vw]">
            <DialogHeader>
              <DialogTitle>{t("codeBlock.preview")}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg border">
              <CodePreview kind={previewKind} code={code} onError={onPreviewError} />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </CodeBlock>
  );
};

const MarkdownCode = ({
  node: _node,
  className,
  children,
  ...props
}: ComponentProps<"code"> & ExtraProps) => {
  // Streamdown marks fenced code with data-block. Everything else is inline.
  if (!("data-block" in props)) {
    return (
      <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.9em]" {...props}>
        {children}
      </code>
    );
  }

  return (
    <MarkdownCodeBlock
      code={typeof children === "string" ? children : ""}
      language={/language-(\S+)/.exec(className ?? "")?.[1] ?? ""}
    />
  );
};

const plugins = { cjk, math };
const components = { img: MarkdownImage, code: MarkdownCode };

/** Renders model output; `isAnimating` must be set while it streams so open code fences are detected. */
const Markdown = ({ children, isAnimating }: { children: string; isAnimating?: boolean }) => (
  <Streamdown
    animated={{ animation: "blurIn" }}
    isAnimating={isAnimating}
    plugins={plugins}
    components={components}
    linkSafety={{ enabled: false }}
  >
    {children}
  </Streamdown>
);

export default Markdown;
