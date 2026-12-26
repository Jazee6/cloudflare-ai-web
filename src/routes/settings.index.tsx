import { createFileRoute } from "@tanstack/react-router";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { useSettings } from "@/components/settings-provider";
import { Field, FieldError, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useTheme } from "@/hooks/use-theme";
import {
  MAX_CONTEXT_MESSAGE_LIMIT,
  MAX_CUSTOM_INSTRUCTIONS_LENGTH,
  MIN_CONTEXT_MESSAGE_LIMIT,
  type WebFetchPolicy,
} from "@/lib/settings";
import { parseThemePreference } from "@/lib/theme";
import { useI18n, useLanguagePreference } from "@/hooks/use-i18n";
import { type LanguagePreference, LOCALES, parseLanguagePreference } from "@/lib/locale";
import type { MessageKey } from "@/locales/en";

export const Route = createFileRoute("/settings/")({ component: GeneralSettings });

const WEB_FETCH_POLICY_KEYS = {
  auto: "settings.general.webFetchAuto",
  "zero-quota": "settings.general.webFetchZeroQuota",
} as const satisfies Record<WebFetchPolicy, MessageKey>;

const LANGUAGE_LABELS: Record<Exclude<LanguagePreference, "system">, string> = {
  "zh-CN": "简体中文",
  en: "English",
};

function GeneralSettings() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const { preference: language, setPreference: setLanguage } = useLanguagePreference();
  const { ready } = useSettings();

  return (
    <FieldGroup className="gap-5">
      <Field>
        <FieldLabel>{t("settings.general.theme")}</FieldLabel>
        <ToggleGroup
          multiple={false}
          variant="outline"
          value={[theme]}
          onValueChange={(values) => {
            if (values[0]) {
              setTheme(parseThemePreference(values[0]));
            }
          }}
        >
          <ToggleGroupItem value="system">
            <MonitorIcon />
            {t("settings.general.system")}
          </ToggleGroupItem>
          <ToggleGroupItem value="light">
            <SunIcon />
            {t("settings.general.light")}
          </ToggleGroupItem>
          <ToggleGroupItem value="dark">
            <MoonIcon />
            {t("settings.general.dark")}
          </ToggleGroupItem>
        </ToggleGroup>
      </Field>

      <Field>
        <FieldLabel>{t("settings.general.language")}</FieldLabel>
        <ToggleGroup
          multiple={false}
          variant="outline"
          value={[language]}
          onValueChange={(values) => {
            if (values[0]) {
              setLanguage(parseLanguagePreference(values[0]));
            }
          }}
        >
          <ToggleGroupItem value="system">
            <MonitorIcon />
            {t("settings.general.system")}
          </ToggleGroupItem>
          {LOCALES.map((locale) => (
            <ToggleGroupItem key={locale} value={locale} lang={locale}>
              {LANGUAGE_LABELS[locale]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>

      <FieldSeparator />

      {/* The instructions draft starts from stored settings, so it waits for them to load. */}
      {ready ? (
        <ChatSettings />
      ) : (
        <div className="flex flex-col gap-5">
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-6 rounded-lg" />
          <Skeleton className="h-14 rounded-lg" />
        </div>
      )}
    </FieldGroup>
  );
}

/** Saved on blur, and on leaving the page, which does not blur the field first. */
function CustomInstructions() {
  const { t } = useI18n();
  const { settings, updateSettings } = useSettings();
  const [draft, setDraft] = useState(settings.customInstructions);
  const [invalid, setInvalid] = useState(false);

  const save = () => {
    const customInstructions = draft.trim();
    const tooLong = customInstructions.length > MAX_CUSTOM_INSTRUCTIONS_LENGTH;
    setInvalid(tooLong);
    if (!tooLong && customInstructions !== settings.customInstructions) {
      updateSettings({ customInstructions });
    }
  };

  const saveOnLeave = useEffectEvent(save);
  useEffect(() => () => saveOnLeave(), []);

  return (
    <Field data-invalid={invalid ? "true" : undefined}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="settings-custom-instructions">
          {t("settings.general.customInstructions")}
        </FieldLabel>
        <span className="text-xs text-muted-foreground tabular-nums">
          {draft.length}/{MAX_CUSTOM_INSTRUCTIONS_LENGTH}
        </span>
      </div>
      <Textarea
        id="settings-custom-instructions"
        rows={4}
        placeholder={t("settings.general.customInstructionsPlaceholder")}
        value={draft}
        onBlur={save}
        onChange={(event) => setDraft(event.target.value)}
        aria-invalid={invalid}
      />
      {invalid && (
        <FieldError>
          {t("settings.general.instructionsTooLong", { max: MAX_CUSTOM_INSTRUCTIONS_LENGTH })}
        </FieldError>
      )}
    </Field>
  );
}

function ChatSettings() {
  const { t } = useI18n();
  const { settings, updateSettings } = useSettings();

  return (
    <>
      <CustomInstructions />

      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel>{t("settings.general.contextMessages")}</FieldLabel>
          <span className="text-xs text-muted-foreground tabular-nums">
            {settings.contextMessageLimit}
          </span>
        </div>
        <Slider
          min={MIN_CONTEXT_MESSAGE_LIMIT}
          max={MAX_CONTEXT_MESSAGE_LIMIT}
          step={1}
          value={[settings.contextMessageLimit]}
          onValueChange={(value) => {
            const next = Array.isArray(value) ? value[0] : value;
            if (typeof next === "number") {
              updateSettings({ contextMessageLimit: next });
            }
          }}
        />
      </Field>

      <Field orientation="horizontal" className="justify-between">
        <FieldLabel htmlFor="settings-skip-cache">{t("settings.general.skipCache")}</FieldLabel>
        <Switch
          id="settings-skip-cache"
          checked={settings.skipGatewayCache}
          onCheckedChange={(skipGatewayCache) => updateSettings({ skipGatewayCache })}
        />
      </Field>

      <Field>
        <FieldLabel>{t("settings.general.webFetch")}</FieldLabel>
        <Select
          items={{
            auto: t(WEB_FETCH_POLICY_KEYS.auto),
            "zero-quota": t(WEB_FETCH_POLICY_KEYS["zero-quota"]),
          }}
          value={settings.webFetchPolicy}
          onValueChange={(value) => {
            if (value === "auto" || value === "zero-quota") {
              updateSettings({ webFetchPolicy: value });
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{t(WEB_FETCH_POLICY_KEYS.auto)}</SelectItem>
            <SelectItem value="zero-quota">{t(WEB_FETCH_POLICY_KEYS["zero-quota"])}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </>
  );
}
