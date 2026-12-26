import { useLiveQuery } from "dexie-react-hooks";
import { MoreHorizontal, Plus, SearchIcon, SettingsIcon } from "lucide-react";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationMenuItems, useConversationDialogs } from "@/components/conversation-actions";
import ConversationSearch from "@/components/conversation-search";
import LoadingIndicator from "@/components/loading-indicator";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/hooks/use-i18n";
import { listSessions, SESSIONS_PAGE_SIZE } from "@/lib/conversation-store";
import type { Session } from "@/lib/db";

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
  const pathname = useLocation({ select: (location) => location.pathname });
  const { t } = useI18n();
  const { isMobile, setOpenMobile } = useSidebar();
  const { dialogs, ...menuActions } = useConversationDialogs();
  const [searchOpen, setSearchOpen] = useState(false);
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

  // On mobile the sidebar covers the page it just opened.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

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
                    const { id, name } = session;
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
                          <DropdownMenuContent
                            side={isMobile ? "bottom" : "right"}
                            align={isMobile ? "end" : "start"}
                            className="w-auto"
                          >
                            <ConversationMenuItems session={session} {...menuActions} />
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

              <Button
                variant="ghost"
                className="ml-auto"
                render={<Link to="/" />}
                nativeButton={false}
              >
                {t("sidebar.newChat")}
                <Plus />
              </Button>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <ConversationSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onNavigate={() => setOpenMobile(false)}
      />

      {dialogs}
    </>
  );
};

export default AppSidebar;
