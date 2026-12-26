import { useForm } from "@tanstack/react-form";
import * as v from "valibot";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { useI18n } from "@/hooks/use-i18n";

const formSchema = v.object({
  text: v.pipe(v.string(), v.trim(), v.minLength(1)),
});

/** Rewords a prompt in place of its bubble; Enter sends, Escape cancels. */
const PromptEditor = ({
  initialText,
  onSubmit,
  onCancel,
}: {
  initialText: string;
  /** Resolves to whether the edit was accepted; a rejected one keeps the editor open. */
  onSubmit: (text: string) => Promise<boolean>;
  onCancel: () => void;
}) => {
  const { t } = useI18n();
  const form = useForm({
    defaultValues: { text: initialText },
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      if (await onSubmit(value.text)) {
        onCancel();
      }
    },
  });

  return (
    <form
      data-slot="prompt-editor"
      // Leaves room for the focus ring, which the message list would clip.
      className="w-full p-1"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <InputGroup>
        <form.Field name="text">
          {(field) => (
            <InputGroupTextarea
              autoFocus
              className="max-h-[50vh] scrollbar-auto scrollbar-thumb-border scrollbar-track-transparent"
              aria-label={t("chatInput.message")}
              value={field.state.value}
              onFocus={(event) => {
                const { length } = event.target.value;
                event.target.setSelectionRange(length, length);
              }}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) {
                  return;
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void form.handleSubmit();
                } else if (event.key === "Escape") {
                  onCancel();
                }
              }}
            />
          )}
        </form.Field>
        <InputGroupAddon align="block-end" className="justify-end">
          <InputGroupButton size="sm" onClick={onCancel}>
            {t("common.cancel")}
          </InputGroupButton>
          <form.Subscribe
            selector={(state) => ({
              empty: !state.values.text.trim(),
              submitting: state.isSubmitting,
            })}
          >
            {({ empty, submitting }) => (
              <InputGroupButton
                type="submit"
                size="sm"
                variant="default"
                disabled={empty || submitting}
              >
                {t("chatInput.send")}
              </InputGroupButton>
            )}
          </form.Subscribe>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
};

export default PromptEditor;
