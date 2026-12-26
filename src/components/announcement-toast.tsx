import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { useModelCatalogState } from "@/components/model-catalog-provider";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/hooks/use-i18n";
import {
  ANNOUNCEMENT_DISMISSED_KEY,
  announcementId,
  isSitePath,
  localizeText,
} from "@/lib/announcement";

const readDismissed = () => {
  try {
    return window.localStorage.getItem(ANNOUNCEMENT_DISMISSED_KEY);
  } catch {
    return null;
  }
};

const writeDismissed = (id: string) => {
  try {
    window.localStorage.setItem(ANNOUNCEMENT_DISMISSED_KEY, id);
  } catch {
    // Ignore storage quota or private browsing failures; it shows again on the next visit.
  }
};

/**
 * Shows the deployment's Announcement as a toast that stays until the visitor closes it. Leaving
 * the page this is rendered on takes it down without dismissing it.
 */
const AnnouncementToast = () => {
  const { announcement } = useModelCatalogState();
  const { t, locale } = useI18n();
  const router = useRouter();
  const id = announcement ? announcementId(announcement) : null;

  const show = useEffectEvent((onClose: () => void) => {
    if (!announcement) {
      return;
    }
    const { title, description, url } = announcement;
    const toastId = toast.add({
      title: localizeText(title, locale),
      description: description ? localizeText(description, locale) : undefined,
      timeout: 0,
      onClose,
      actionProps: url
        ? {
            children: t("announcement.details"),
            onClick: () => {
              toast.close(toastId);
              if (isSitePath(url)) {
                router.history.push(url);
              } else {
                window.open(url, "_blank", "noopener");
              }
            },
          }
        : undefined,
    });
    return toastId;
  });

  useEffect(() => {
    if (!id || readDismissed() === id) {
      return;
    }
    let leaving = false;
    const toastId = show(() => {
      if (!leaving) {
        writeDismissed(id);
      }
    });
    return () => {
      leaving = true;
      if (toastId) {
        toast.close(toastId);
      }
    };
  }, [id, locale]);

  return null;
};

export default AnnouncementToast;
