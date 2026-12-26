import { useNavigate, useParams } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ChevronDownIcon,
  DownloadIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { NameDialog } from "@/components/name-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDialogState } from "@/hooks/use-dialog-state";
import { useI18n } from "@/hooks/use-i18n";
import { exportConversationMarkdown } from "@/lib/conversation-markdown";
import {
  deleteConversation,
  MAX_SESSION_NAME_LENGTH,
  renameConversation,
  setConversationPinned,
} from "@/lib/conversation-store";
import { db, type Session } from "@/lib/db";
import { downloadTextFile } from "@/lib/download";

/** The rename and delete dialogs behind `ConversationMenuItems`; render `dialogs` once. */
export const useConversationDialogs = () => {
  const sessionId = useParams({ strict: false, select: (params) => params.sessionId });
  const navigate = useNavigate();
  const { t } = useI18n();
  const renameDialog = useDialogState<Session>();
  const deleteDialog = useDialogState<Session>();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!deleteDialog.data || deleting) {
      return;
    }
    setDeleting(true);
    try {
      const { id } = deleteDialog.data;
      await deleteConversation(id);
      deleteDialog.close();
      if (id === sessionId) {
        void navigate({ to: "/" });
      }
    } finally {
      setDeleting(false);
    }
  };

  const dialogs = (
    <>
      <NameDialog
        open={renameDialog.open}
        onOpenChange={renameDialog.onOpenChange}
        title={t("sidebar.renameTitle")}
        submitLabel={t("sidebar.rename")}
        initialName={renameDialog.data?.name}
        maxLength={MAX_SESSION_NAME_LENGTH}
        onSubmit={(name) => {
          if (renameDialog.data) {
            void renameConversation(renameDialog.data.id, name);
          }
        }}
      />

      <AlertDialog
        open={deleteDialog.open}
        onOpenChange={(open) => {
          if (!deleting) {
            deleteDialog.onOpenChange(open);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("sidebar.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("sidebar.deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={() => void handleDelete()}>
              {deleting && <Spinner />}
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  return { onRename: renameDialog.show, onDelete: deleteDialog.show, dialogs };
};

/** What can be done to a conversation, for the menus in the sidebar and above the chat. */
export const ConversationMenuItems = ({
  session,
  onRename,
  onDelete,
}: {
  session: Session;
  onRename: (session: Session) => void;
  onDelete: (session: Session) => void;
}) => {
  const { t } = useI18n();
  const { id, pinnedAt } = session;

  const handleExport = async () => {
    try {
      const { filename, content } = await exportConversationMarkdown(id, {
        you: t("export.you"),
        assistant: t("export.assistant"),
        image: t("export.image"),
        attachment: t("export.attachment"),
        sources: t("export.sources"),
      });
      downloadTextFile(content, filename, "text/markdown;charset=utf-8");
    } catch {
      toast.add({ title: t("export.failed"), type: "error" });
    }
  };

  return (
    <>
      <DropdownMenuItem onClick={() => onRename(session)}>
        <PencilIcon />
        {t("sidebar.rename")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void setConversationPinned(id, !pinnedAt)}>
        {pinnedAt ? <PinOffIcon /> : <PinIcon />}
        {pinnedAt ? t("sidebar.unpin") : t("sidebar.pin")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void handleExport()}>
        <DownloadIcon />
        {t("sidebar.exportMarkdown")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onClick={() => onDelete(session)}>
        <Trash2Icon />
        {t("common.delete")}
      </DropdownMenuItem>
    </>
  );
};

/** The open conversation's name, which opens its menu. */
export const ConversationTitle = ({ sessionId }: { sessionId: string }) => {
  const { t } = useI18n();
  const session = useLiveQuery(() => db.session.get(sessionId), [sessionId]);
  const { dialogs, ...menuActions } = useConversationDialogs();

  return (
    <>
      {session && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                className="max-w-full min-w-0 shrink"
                aria-label={t("sidebar.chatActions", { name: session.name })}
              />
            }
          >
            <span className="truncate">{session.name}</span>
            <ChevronDownIcon className="text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto">
            <ConversationMenuItems session={session} {...menuActions} />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {dialogs}
    </>
  );
};
