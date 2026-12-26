import { GitHubLogo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SOURCE_URL } from "@/lib/site";
import { version } from "../../package.json";

/** Links to the source code, with the running version as its tooltip. */
const RepositoryLink = () => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          aria-label={`GitHub v${version}`}
          render={<a href={SOURCE_URL} target="_blank" rel="noopener" />}
        />
      }
    >
      <GitHubLogo />
    </TooltipTrigger>
    <TooltipContent>v{version}</TooltipContent>
  </Tooltip>
);

export default RepositoryLink;
