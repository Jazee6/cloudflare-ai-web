import type { ChatStatus, UIMessage } from "ai";
import { CircleAlertIcon, RefreshCcwIcon } from "lucide-react";
import { memo } from "react";
import AssistantChatItem from "@/components/assistant-chat-item";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MessageScrollerContent, MessageScrollerItem } from "@/components/ui/message-scroller";
import UserChatItem from "@/components/user-chat-item";
import { type AppError, appError } from "@/lib/error-codes";
import { type Failure, getFailure } from "@/lib/failed-response";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";

const FailureAlert = ({ error, onRetry }: { error: Failure; onRetry?: () => void }) => {
  const { t, tError } = useI18n();
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle className="font-normal">{tError(error)}</AlertTitle>
      {onRetry && (
        <AlertAction>
          <Button variant="outline" size="xs" onClick={onRetry}>
            <RefreshCcwIcon />
            {t("common.retry")}
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
};

/** Why the latest prompt has no response: an error, a Stop, or neither when the page was interrupted. */
export interface UnansweredPrompt {
  error: AppError | null;
  stopped: boolean;
}

const UnansweredNotice = ({
  unanswered: { error, stopped },
  onRetry,
}: {
  unanswered: UnansweredPrompt;
  onRetry?: () => void;
}) => {
  const { t, tError } = useI18n();
  if (error) {
    return <FailureAlert error={error} onRetry={onRetry} />;
  }
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      {stopped ? t("chat.stopped") : tError(appError("noResponse"))}
      {onRetry && (
        <Button variant="outline" size="xs" onClick={onRetry}>
          <RefreshCcwIcon />
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
};

/** Whether a response has nothing to show yet; its first chunks only announce it. */
const isBlank = (message?: UIMessage) =>
  message?.role !== "assistant" || message.parts.every((part) => part.type === "step-start");

const ChatList = memo(
  ({
    messages,
    status,
    unanswered,
    onRetry,
    onEditPrompt,
    onFork,
    onUseAsReference,
    className,
  }: {
    messages: UIMessage[];
    status: ChatStatus;
    /** Set while the latest prompt has no response; shown with a Retry until it gets one. */
    unanswered?: UnansweredPrompt | null;
    /** Retries the latest response; only offered on that response. */
    onRetry?: () => void;
    /** Performs a Prompt Edit; resolves to whether it was accepted. */
    onEditPrompt?: (messageId: string, text: string) => Promise<boolean>;
    /** Creates a Fork that ends with the given response. */
    onFork?: (messageId: string) => void;
    /** Offered on every image in the conversation while the selected model takes references. */
    onUseAsReference?: (image: Blob) => void;
    className?: string;
  }) => {
    const { t } = useI18n();
    const busy = status === "submitted" || status === "streaming";
    // Only the latest prompt: the scroller would jump to an earlier one that was never scrolled to
    // whenever a row takes the place of another.
    const latestPromptId = messages.findLast((message) => message.role === "user")?.id;

    return (
      <MessageScrollerContent aria-busy={busy} className={cn("gap-4", className)}>
        {messages.map((message, index) => {
          const isLastMessage = index === messages.length - 1;

          if (message.role === "user") {
            return (
              <MessageScrollerItem
                key={message.id}
                messageId={message.id}
                scrollAnchor={message.id === latestPromptId}
                className="ani-slide-top"
              >
                <UserChatItem
                  message={message}
                  onEdit={
                    onEditPrompt && !busy ? (text) => onEditPrompt(message.id, text) : undefined
                  }
                  onUseAsReference={onUseAsReference}
                />
              </MessageScrollerItem>
            );
          }

          const failure = getFailure(message);
          if (failure) {
            return (
              <MessageScrollerItem
                key={message.id}
                messageId={message.id}
                className="ani-slide-top"
              >
                <FailureAlert
                  error={failure}
                  onRetry={isLastMessage && !busy ? onRetry : undefined}
                />
              </MessageScrollerItem>
            );
          }

          if (message.role === "assistant") {
            return (
              <MessageScrollerItem
                key={message.id}
                messageId={message.id}
                className="ani-slide-top"
              >
                <AssistantChatItem
                  message={message}
                  latest={isLastMessage}
                  streaming={busy && isLastMessage}
                  onRetry={isLastMessage && !busy ? onRetry : undefined}
                  onFork={onFork && !busy ? () => onFork(message.id) : undefined}
                  onUseAsReference={onUseAsReference}
                />
              </MessageScrollerItem>
            );
          }

          return null;
        })}

        {unanswered && (
          <MessageScrollerItem className="ani-slide-top">
            <UnansweredNotice unanswered={unanswered} onRetry={onRetry} />
          </MessageScrollerItem>
        )}

        {(status === "submitted" || (status === "streaming" && isBlank(messages.at(-1)))) && (
          <MessageScrollerItem className="ani-slide-top">
            <span className="shimmer text-sm text-muted-foreground">{t("chat.generating")}</span>
          </MessageScrollerItem>
        )}
      </MessageScrollerContent>
    );
  },
);

export default ChatList;
