import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useI18n } from "@/hooks/use-i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import { type ConversationSearchResult, searchConversations } from "@/lib/conversation-search";

const SEARCH_DELAY_MS = 150;
// By slot, because toasts have the dialog role too.
const OPEN_DIALOG_SELECTOR =
  "[data-slot=dialog-content], [data-slot=alert-dialog-content], [data-slot=drawer-content]";

const SearchCommand = ({ onSelect }: { onSelect: (sessionId: string) => void }) => {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  // Null until the first search finishes, so "no results" never flashes.
  const [results, setResults] = useState<ConversationSearchResult[] | null>(null);
  // cmdk does not select results that arrive after typing, so Enter would do nothing.
  const [selected, setSelected] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => {
        searchConversations(query, { signal: controller.signal })
          .catch(() => [])
          .then((found) => {
            if (!controller.signal.aborted) {
              setResults(found);
              setSelected(found[0]?.session.id ?? "");
            }
          });
      },
      query ? SEARCH_DELAY_MS : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [query]);

  return (
    <Command shouldFilter={false} value={selected} onValueChange={setSelected}>
      <CommandInput
        placeholder={t("search.placeholder")}
        value={query}
        onValueChange={setQuery}
        autoFocus
      />
      <CommandList className="max-h-[60vh] pt-1">
        {results?.length === 0 && <CommandEmpty>{t("search.empty")}</CommandEmpty>}
        {results?.map(({ session, snippet }) => (
          <CommandItem key={session.id} value={session.id} onSelect={() => onSelect(session.id)}>
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{session.name}</span>
              {snippet && (
                <span className="truncate text-xs text-muted-foreground">
                  {snippet.before}
                  <span className="font-medium text-foreground">{snippet.match}</span>
                  {snippet.after}
                </span>
              )}
            </span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
};

/** Finds a conversation by name or message; opens with ⌘K or Ctrl+K from anywhere. */
const ConversationSearch = ({
  open,
  onOpenChange,
  onNavigate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate?: () => void;
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
        event.preventDefault();
        // Never stacks on top of another dialog.
        if (open || !document.querySelector(OPEN_DIALOG_SELECTOR)) {
          onOpenChange(!open);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const search = (
    <SearchCommand
      onSelect={(sessionId) => {
        onOpenChange(false);
        onNavigate?.();
        void navigate({ to: "/c/$sessionId", params: { sessionId } });
      }}
    />
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <DrawerHeader className="sr-only">
            <DrawerTitle>{t("search.title")}</DrawerTitle>
            <DrawerDescription>{t("search.description")}</DrawerDescription>
          </DrawerHeader>
          <div className="p-2 pb-4">{search}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("search.title")}
      description={t("search.description")}
      className="max-w-xl"
    >
      {search}
    </CommandDialog>
  );
};

export default ConversationSearch;
