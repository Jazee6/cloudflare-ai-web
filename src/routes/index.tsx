import { createFileRoute, useNavigate } from "@tanstack/react-router";
import AnnouncementToast from "@/components/announcement-toast";
import AuthDialog from "@/components/auth-dialog";
import ChatInput, { type onSendMessageProps } from "@/components/chat-input";
import { useModelCatalog } from "@/components/model-catalog-provider";
import { useSelectedModel } from "@/components/model-layout-provider";
import { TextEffect } from "@/components/ui/text-effect";
import { toast } from "@/components/ui/toast";
import { useAuthRetry } from "@/hooks/use-auth-retry";
import { useImageTurn } from "@/hooks/use-image-turn";
import { createConversation, createUserMessage } from "@/lib/conversation-store";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const models = useModelCatalog();
  const imageTurn = useImageTurn(useSelectedModel(models));
  const { authDialog, handleUnauthorized, resetAuthRetry } = useAuthRetry(() => {});

  const onSendMessage = async ({ text, files, attachments, imagePrompt }: onSendMessageProps) => {
    resetAuthRetry();
    try {
      const sessionId = await createConversation(
        imagePrompt ?? createUserMessage(text, files, attachments),
      );
      await navigate({
        to: "/c/$sessionId",
        params: { sessionId },
        search: { new: true },
        replace: true,
      });
    } catch {
      toast.add({ title: t("home.startFailed"), type: "error" });
    }
  };

  return (
    <div className="flex h-full flex-col justify-center gap-6 px-4 pb-[12vh]">
      <TextEffect
        key={t("home.greeting")}
        className="text-center text-2xl font-semibold tracking-tight text-balance"
      >
        {t("home.greeting")}
      </TextEffect>
      <ChatInput
        models={models}
        imageTurn={imageTurn}
        className="mx-auto w-full max-w-3xl [view-transition-name:chat-input]"
        onSendMessage={onSendMessage}
        onUnauthorized={handleUnauthorized}
      />

      <AnnouncementToast />
      <AuthDialog {...authDialog} />
    </div>
  );
}
