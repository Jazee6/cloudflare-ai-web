import { useLiveQuery } from "dexie-react-hooks";
import {
  DownloadIcon,
  MoreHorizontal,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Plus,
  SearchIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConversationSearch from "@/components/conversation-search";
import LoadingIndicator from "@/components/loading-indicator";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDialogState } from "@/hooks/use-dialog-state";
import { useI18n } from "@/hooks/use-i18n";
import {
  deleteConversation,
  listSessions,
  MAX_SESSION_NAME_LENGTH,
  renameConversation,
  SESSIONS_PAGE_SIZE,
  setConversationPinned,
} from "@/lib/conversation-store";
import { exportConversationMarkdown } from "@/lib/conversation-markdown";
import type { Session } from "@/lib/db";
import { downloadTextFile } from "@/lib/download";

/** Fixed widths so the server and client render the same skeleton. */
const SKELETON_WIDTHS = ["72%", "56%", "84%", "64%", "48%", "76%"];

interface GroupedSessions {
  type: "pinned" | "today" | "last7Days" | "last30Days" | "earlier";
  sessions: Session[];
}

/** Asks for more sessions whenever the end of the list scrolls into view. */
const LoadMore = ({ onVisible }: { onVisible: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        onVisible();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <div ref={ref} className="flex justify-center p-2">
      <Spinner />
    </div>
  );
};

const AppSidebar = () => {
  const sessionId = useParams({ strict: false, select: (params) => params.sessionId });
  const navigate = useNavigate();
  const { t } = useI18n();
  const { setOpenMobile } = useSidebar();
  const deleteDialog = useDialogState<Session>();
  const renameDialog = useDialogState<Session>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [limit, setLimit] = useState(SESSIONS_PAGE_SIZE);

  const sessions = useLiveQuery(() => listSessions(limit), [limit]);

  const groupedSessions = useMemo(
    () =>
      sessions?.recent.reduce(
        (groups, session) => {
          const now = new Date();
          const updatedAt = new Date(session.updatedAt);
          const diffTime = now.getTime() - updatedAt.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

          let groupType: GroupedSessions["type"];
          if (diffDays === 0) {
            groupType = "today";
          } else if (diffDays <= 7) {
            groupType = "last7Days";
          } else if (diffDays <= 30) {
            groupType = "last30Days";
          } else {
            groupType = "earlier";
          }

          const group = groups.find((g) => g.type === groupType);
          if (group) {
            group.sessions.push(session);
          } else {
            groups.push({ type: groupType, sessions: [session] });
          }
          return groups;
        },
        (sessions.pinned.length > 0
          ? [{ type: "pinned", sessions: sessions.pinned }]
          : []) as GroupedSessions[],
      ) ?? [],
    [sessions],
  );

  const loadMore = useCallback(() => setLimit((current) => current + SESSIONS_PAGE_SIZE), []);

  const handleExport = async (id: string) => {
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

  return (
    <>
      <Sidebar>
        <SidebarContent className="scroll-fade-y scrollbar-auto scrollbar-thumb-border scrollbar-track-transparent">
          {sessions === undefined && (
            <SidebarGroup aria-hidden>
              <div className="flex h-8 items-center px-2">
                <Skeleton className="h-3 w-12" />
              </div>
              <SidebarMenu>
                {SKELETON_WIDTHS.map((width) => (
                  <SidebarMenuItem key={width} className="flex h-8 items-center px-2">
                    <Skeleton className="h-4" style={{ width }} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
          {groupedSessions.map(({ type, sessions }) => (
            <SidebarGroup key={type}>
              <SidebarGroupLabel>{t(`sidebar.${type}`)}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {sessions.map((session) => {
                    const { id, name, pinnedAt } = session;
                    return (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton
                          render={<Link to="/c/$sessionId" params={{ sessionId: id }} />}
                          isActive={sessionId === id}
                        >
                          <span className="truncate">{name}</span>
                          <LoadingIndicator pathname={`/c/${id}`} className="ml-auto" />
                        </SidebarMenuButton>

                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <SidebarMenuAction
                                showOnHover={sessionId !== id}
                                aria-label={t("sidebar.chatActions", { name })}
                              />
                            }
                          >
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="right" align="start">
                            <DropdownMenuItem onClick={() => renameDialog.show(session)}>
                              <PencilIcon />
                              {t("sidebar.rename")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => void setConversationPinned(id, !pinnedAt)}
                            >
                              {pinnedAt ? <PinOffIcon /> : <PinIcon />}
                              {pinnedAt ? t("sidebar.unpin") : t("sidebar.pin")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void handleExport(id)}>
                              <DownloadIcon />
                              {t("sidebar.exportMarkdown")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => deleteDialog.show(session)}
                            >
                              <Trash2Icon />
                              {t("common.delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
          {/* Remounts once a page has arrived, so a list still in view asks for the next one. */}
          {sessions?.hasMore && <LoadMore key={sessions.recent.length} onVisible={loadMore} />}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem className="flex items-center gap-1">
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("sidebar.settings")}
                render={<Link to="/settings" />}
                nativeButton={false}
              >
                <SettingsIcon />
              </Button>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("search.title")}
                      onClick={() => setSearchOpen(true)}
                    />
                  }
                >
                  <SearchIcon />
                </TooltipTrigger>
                <TooltipContent>
                  {t("search.title")} {/Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl+K"}
                </TooltipContent>
              </Tooltip>

              <Link to="/" className="ml-auto">
                <Button variant="ghost">
                  {t("sidebar.newChat")}
                  <Plus />
                </Button>
              </Link>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <ConversationSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onNavigate={() => setOpenMobile(false)}
      />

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
};

export default AppSidebar;
