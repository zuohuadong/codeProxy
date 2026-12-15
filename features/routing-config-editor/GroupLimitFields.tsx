import { useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  routingConfigApi,
  type RoutingConfigSupport,
} from "@code-proxy/api-client/endpoints/routing-config";
import { Button, Select, TextInput, useToast } from "@code-proxy/ui";
import {
  DEFAULT_STICKY_MAX_REQUESTS,
  type RoutingRebindPolicy,
  type RoutingSticky,
} from "@features/visual-config-editor";
import { Field } from "./fields";
import type { StreamGuardsDraft } from "./streamGuards";

/** Typed text is only accepted while it matches the pattern. */
const acceptMatching =
  (pattern: RegExp, apply: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.currentTarget.value;
    if (pattern.test(value)) apply(value);
  };

/** Session-sticky limits, rebind-on policy, and online sticky release action. */
export function StickyLimitFields({
  sticky,
  disabled,
  onChange,
}: {
  sticky: RoutingSticky;
  disabled?: boolean;
  onChange: (patch: Partial<RoutingSticky>) => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [sessionIdToRelease, setSessionIdToRelease] = useState("");
  const [releasing, setReleasing] = useState(false);

  const handleRelease = async (all: boolean) => {
    if (!all && !sessionIdToRelease.trim()) return;
    setReleasing(true);
    try {
      await routingConfigApi.releaseSessionAffinity(
        all ? { all: true } : { sessionId: sessionIdToRelease.trim() },
      );
      if (!all) setSessionIdToRelease("");
      notify({
        type: "success",
        message: all
          ? t("channel_groups_page.sticky_release_all_done")
          : t("channel_groups_page.sticky_release_session_done"),
      });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("common.operation_failed"),
      });
    } finally {
      setReleasing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("channel_groups_page.sticky_max_requests_label")}
          hint={t("channel_groups_page.sticky_max_requests_hint")}
        >
          <TextInput
            value={sticky.maxRequests}
            onChange={acceptMatching(/^\d*$/, (maxRequests) => onChange({ maxRequests }))}
            placeholder={String(DEFAULT_STICKY_MAX_REQUESTS)}
            inputMode="numeric"
            aria-label={t("channel_groups_page.sticky_max_requests_label")}
            disabled={disabled}
          />
        </Field>
        <Field
          label={t("channel_groups_page.sticky_release_label")}
          hint={t("channel_groups_page.sticky_release_hint")}
        >
          <TextInput
            value={sticky.releaseAtLoad}
            onChange={acceptMatching(/^\d*\.?\d*$/, (releaseAtLoad) =>
              onChange({ releaseAtLoad }),
            )}
            placeholder="0.8"
            inputMode="decimal"
            aria-label={t("channel_groups_page.sticky_release_label")}
            disabled={disabled}
          />
        </Field>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("channel_groups_page.sticky_rebind_on_label")}
          hint={t("channel_groups_page.sticky_rebind_on_hint")}
        >
          <Select
            aria-label={t("channel_groups_page.sticky_rebind_on_label")}
            value={sticky.rebindOn ?? ""}
            disabled={disabled}
            className="w-full"
            options={[
              { value: "", label: t("channel_groups_page.sticky_rebind_follow") },
              { value: "any", label: t("channel_groups_page.sticky_rebind_any") },
              { value: "quota", label: t("channel_groups_page.sticky_rebind_quota") },
              { value: "never", label: t("channel_groups_page.sticky_rebind_never") },
            ]}
            onChange={(next) =>
              onChange({
                rebindOn:
                  next === "any" || next === "quota" || next === "never"
                    ? (next as RoutingRebindPolicy)
                    : "",
              })
            }
          />
        </Field>
        <Field
          label={t("channel_groups_page.sticky_rebind_models_label")}
          hint={t("channel_groups_page.sticky_rebind_models_hint")}
        >
          <TextInput
            value={sticky.rebindOnModelsText ?? ""}
            onChange={(e) => onChange({ rebindOnModelsText: e.currentTarget.value })}
            placeholder="gpt-5, claude-opus-4-6"
            aria-label={t("channel_groups_page.sticky_rebind_models_label")}
            disabled={disabled}
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <TextInput
            value={sessionIdToRelease}
            onChange={(e) => setSessionIdToRelease(e.currentTarget.value)}
            placeholder={t("channel_groups_page.sticky_release_session_placeholder")}
            disabled={disabled || releasing}
          />
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled || releasing || !sessionIdToRelease.trim()}
          onClick={() => void handleRelease(false)}
        >
          {t("channel_groups_page.sticky_release_session_btn")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled || releasing}
          onClick={() => void handleRelease(true)}
        >
          {t("channel_groups_page.sticky_release_all_btn")}
        </Button>
      </div>
    </div>
  );
}

/**
 * The first-token timeout and the busy-wait cap. Each appears only when the
 * backend advertises it: the panel updates on its own schedule, and an older
 * backend would neither store nor enforce a value typed here.
 */
export function StreamGuardFields({
  draft,
  support,
  disabled,
  onChange,
}: {
  draft: StreamGuardsDraft;
  support: RoutingConfigSupport;
  disabled?: boolean;
  onChange: (patch: Partial<StreamGuardsDraft>) => void;
}) {
  const { t } = useTranslation();
  if (!support.channelGroupFirstTokenTimeout && !support.channelGroupBusyWait) return null;
  const scope = t("channel_groups_page.stream_guards_scope_tooltip");
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {support.channelGroupFirstTokenTimeout ? (
        <Field
          label={t("channel_groups_page.first_token_timeout_label")}
          tooltip={scope}
          hint={t("channel_groups_page.first_token_timeout_hint")}
        >
          <TextInput
            value={draft.firstTokenTimeout}
            onChange={acceptMatching(/^\d*$/, (firstTokenTimeout) =>
              onChange({ firstTokenTimeout }),
            )}
            placeholder={t("channel_groups_page.first_token_timeout_placeholder")}
            inputMode="numeric"
            aria-label={t("channel_groups_page.first_token_timeout_label")}
            disabled={disabled}
          />
        </Field>
      ) : null}
      {support.channelGroupBusyWait ? (
        <Field
          label={t("channel_groups_page.busy_wait_label")}
          tooltip={scope}
          hint={t("channel_groups_page.busy_wait_hint")}
        >
          <TextInput
            value={draft.busyWaitMax}
            onChange={acceptMatching(/^\d*$/, (busyWaitMax) => onChange({ busyWaitMax }))}
            placeholder={t("channel_groups_page.busy_wait_placeholder")}
            inputMode="numeric"
            aria-label={t("channel_groups_page.busy_wait_label")}
            disabled={disabled}
          />
        </Field>
      ) : null}
    </div>
  );
}
