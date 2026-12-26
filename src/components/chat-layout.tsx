import AuthDialog from "@/components/auth-dialog";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import type { AuthDialogState } from "@/hooks/use-auth-retry";

/** The height of the top bar (`h-16`), which messages scroll under. */
const HEADER_HEIGHT = 64;

const ChatLayout = ({
  authDialog,
  title,
  children,
  bottomBar,
}: {
  authDialog: AuthDialogState;
  title: React.ReactNode;
  children: React.ReactNode;
  bottomBar: React.ReactNode;
}) => {
  return (
    <div className="relative flex h-dvh flex-col">
      {/* The padding leaves room for the buttons of the page header above it. */}
      <div className="absolute inset-x-0 top-0 z-10 flex h-16 items-center px-14 app-blur">
        {title}
      </div>

      <MessageScrollerProvider autoScroll scrollMargin={HEADER_HEIGHT}>
        <MessageScroller className="flex-1">
          <MessageScrollerViewport className="px-2 scrollbar-gutter-both">
            {children}
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <div className="px-2 pb-2 md:pb-4">{bottomBar}</div>

      <AuthDialog {...authDialog} />
    </div>
  );
};

export default ChatLayout;
