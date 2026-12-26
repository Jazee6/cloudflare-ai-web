import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import * as v from "valibot";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { useI18n } from "@/hooks/use-i18n";

/** Asks for a name, such as a Model Group's or a conversation's. */
export const NameDialog = ({
  open,
  onOpenChange,
  title,
  submitLabel,
  initialName = "",
  maxLength,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  initialName?: string;
  maxLength: number;
  onSubmit: (name: string) => void;
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const nameSchema = v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.minLength(1, t("nameDialog.required")),
      v.maxLength(maxLength, t("validation.maxLength", { max: maxLength })),
    ),
  });
  const form = useForm({
    defaultValues: { name: initialName },
    validators: { onSubmit: nameSchema },
    onSubmit: ({ value }) => {
      onSubmit(value.name.trim());
      onOpenChange(false);
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({ name: initialName });
    }
  }, [open, initialName, form]);

  const field = (
    <form.Field name="name">
      {(field) => {
        const firstError = field.state.meta.errors[0];
        const errorMessage =
          typeof firstError === "string"
            ? firstError
            : (firstError as { message?: string } | undefined)?.message;
        return (
          <Field data-invalid={errorMessage ? "true" : undefined}>
            <FieldLabel htmlFor="name-dialog-name">{t("nameDialog.name")}</FieldLabel>
            <Input
              id="name-dialog-name"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={Boolean(errorMessage)}
              autoFocus
            />
            {errorMessage && <FieldError>{errorMessage}</FieldError>}
          </Field>
        );
      }}
    </form.Field>
  );

  const actions = (
    <>
      <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
        {t("common.cancel")}
      </Button>
      <Button type="submit">{submitLabel}</Button>
    </>
  );

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-4">
            <DrawerHeader>
              <DrawerTitle>{title}</DrawerTitle>
            </DrawerHeader>
            <div className="px-4">{field}</div>
            <DrawerFooter className="flex-row justify-end">{actions}</DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {field}
          <DialogFooter>{actions}</DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
