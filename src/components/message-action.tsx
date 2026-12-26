import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** An icon-only message action with its label as a tooltip. */
const MessageAction = ({
  label,
  size = "icon-sm",
  onClick,
  children,
}: {
  label: string;
  size?: ComponentProps<typeof Button>["size"];
  onClick: () => void;
  children: ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger
      render={<Button variant="ghost" size={size} aria-label={label} onClick={onClick} />}
    >
      {children}
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

export default MessageAction;
