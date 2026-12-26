import type { ChatStatus, UIMessage } from "ai";
import { CircleAlertIcon, RefreshCcwIcon } from "lucide-react";
import { memo } from "react";
import AssistantChatItem from "@/components/assistant-chat-item";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MessageScrollerContent, MessageScrollerItem } from "@/components/ui/message-scroller";
import UserChatItem from "@/components/user-chat-item";
import type { AppError } from "@/lib/error-codes";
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

const ChatList = memo(
  ({
    messages,
    status,
    unansweredError,
    onRetry,
    onEditPrompt,
    onFork,
    onUseAsReference,
    className,
  }: {
    messages: UIMessage[];
    status: ChatStatus;
    /** Why the latest prompt has no response; shown with a Retry until it gets one. */
    unansweredError?: AppError | null;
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

    return (
      <MessageScrollerContent aria-busy={busy} className={cn("gap-4", className)}>
        {messages.map((message, index) => {
          const isLastMessage = index === messages.length - 1;

          if (message.role === "user") {
            return (
              <MessageScrollerItem
                key={message.id}
                messageId={message.id}
                scrollAnchor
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

        {unansweredError && (
          <MessageScrollerItem className="ani-slide-top">
            <FailureAlert error={unansweredError} onRetry={onRetry} />
          </MessageScrollerItem>
        )}

        {status === "submitted" && (
          <MessageScrollerItem className="ani-slide-top">
            <span className="shimmer text-sm text-muted-foreground">{t("chat.generating")}</span>
          </MessageScrollerItem>
        )}
      </MessageScrollerContent>
    );
  },
);

export default ChatList;
