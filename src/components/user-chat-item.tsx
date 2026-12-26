import type { UIMessage } from "ai";
import { ImagePlusIcon, PencilIcon } from "lucide-react";
import { useState } from "react";
import BlobImage from "@/components/blob-image";
import { ContextAttachmentItem } from "@/components/context-attachment-item";
import ActionButton from "@/components/message-action";
import PromptEditor from "@/components/prompt-editor";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Message, MessageContent, MessageFooter } from "@/components/ui/message";
import { toast } from "@/components/ui/toast";
import ZoomableImage from "@/components/zoomable-image";
import { isContextAttachmentPart } from "@/lib/context-attachments";
import { getImageBlobs, getPromptText } from "@/lib/image-turn";
import { useI18n } from "@/hooks/use-i18n";

const loadImage = async (url: string) => (await fetch(url)).blob();

const UserChatItem = ({
  message,
  onEdit,
  onUseAsReference,
}: {
  message: UIMessage;
  /** Sends the reworded prompt; resolves to whether it was accepted. */
  onEdit?: (text: string) => Promise<boolean>;
  onUseAsReference?: (image: Blob) => void;
}) => {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const { parts } = message;
  const attachments = parts.filter(isContextAttachmentPart);
  const referenceImages = getImageBlobs(message, "data-reference-images");
  const uploadedImages = parts.filter(
    (part) => part.type === "file" && part.mediaType.startsWith("image/"),
  );

  const canEdit = onEdit !== undefined && getPromptText(message) !== undefined;
  const canReference =
    onUseAsReference !== undefined && (uploadedImages.length > 0 || referenceImages.length > 0);

  const referenceUploadedImage = (url: string) => {
    loadImage(url)
      .then((image) => onUseAsReference?.(image))
      .catch(() => {
        toast.add({ title: t("message.referenceLoadFailed"), type: "error" });
      });
  };

  return (
    <Message align="end">
      <MessageContent>
        {attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 p-px">
            {attachments.map((part, index) => (
              <ContextAttachmentItem key={`${part.data.id}-${index}`} attachment={part.data} />
            ))}
          </div>
        )}

        {referenceImages.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {referenceImages.map((image, index) => (
              <BlobImage
                key={index}
                zoomClassName="w-20"
                blob={image}
                alt={`reference-${index + 1}`}
                className="aspect-square w-full rounded-md object-cover transition-all hover:brightness-75"
              />
            ))}
          </div>
        )}

        {parts.map((part, index) => {
          if (part.type === "text") {
            if (editing && onEdit) {
              return (
                <PromptEditor
                  key={`${part.type}-${index}`}
                  initialText={part.text}
                  onSubmit={onEdit}
                  onCancel={() => setEditing(false)}
                />
              );
            }
            return (
              <Bubble key={`${part.type}-${index}`} align="end" variant="secondary">
                <BubbleContent className="whitespace-pre-wrap">{part.text}</BubbleContent>
              </Bubble>
            );
          }

          if (part.type === "file" && part.mediaType.startsWith("image/")) {
            return (
              <ZoomableImage key={`${part.type}-${index}`} className="self-end max-w-[50%]">
                <img
                  src={part.url}
                  alt={part.filename}
                  className="h-auto max-w-full rounded-md object-cover hover:brightness-75 transition-all"
                />
              </ZoomableImage>
            );
          }

          return null;
        })}

        {!editing && (canEdit || canReference) && (
          <MessageFooter className="px-0">
            {canEdit && (
              <div className="opacity-0 transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 pointer-coarse:opacity-100">
                <ActionButton label={t("common.edit")} onClick={() => setEditing(true)}>
                  <PencilIcon />
                </ActionButton>
              </div>
            )}
            {canReference &&
              uploadedImages.map(
                (part, index) =>
                  part.type === "file" && (
                    <ActionButton
                      key={`file-${index}`}
                      label={
                        uploadedImages.length > 1
                          ? t("message.useImageAsReference", { index: index + 1 })
                          : t("message.useAsReference")
                      }
                      onClick={() => referenceUploadedImage(part.url)}
                    >
                      <ImagePlusIcon />
                    </ActionButton>
                  ),
              )}
            {canReference &&
              referenceImages.map((image, index) => (
                <ActionButton
                  key={`reference-${index}`}
                  label={t("message.reuseReference", { index: index + 1 })}
                  onClick={() => onUseAsReference?.(image)}
                >
                  <ImagePlusIcon />
                </ActionButton>
              ))}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
};

export default UserChatItem;
