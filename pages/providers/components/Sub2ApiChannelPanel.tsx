import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  carryRawRecord,
  providersApi,
  type Sub2ApiKeyConfig,
  type Sub2ApiProtocol,
} from "@code-proxy/api-client";
import { Button, Card, SegmentedControl, TextInput, ToggleSwitch, useToast } from "@code-proxy/ui";
import { Plus, Save, Trash2 } from "@code-proxy/ui/icons";

export type Sub2ApiProviderTabId = "zhipu" | "deepseek" | "minimax" | "typesafe";

export const SUB2API_PROVIDER_TABS: readonly Sub2ApiProviderTabId[] = [
  "zhipu",
  "deepseek",
  "minimax",
  "typesafe",
];

export const isSub2ApiProviderTab = (value: string): value is Sub2ApiProviderTabId =>
  (SUB2API_PROVIDER_TABS as readonly string[]).includes(value);

const PROTOCOL_OPTIONS: { value: Sub2ApiProtocol; label: string }[] = [
  { value: "adaptive", label: "Adaptive" },
  { value: "openai", label: "OpenAI Chat" },
  { value: "responses", label: "Responses" },
  { value: "anthropic", label: "Anthropic" },
];

async function fetchChannelConfigs(channel: Sub2ApiProviderTabId): Promise<Sub2ApiKeyConfig[]> {
  switch (channel) {
    case "zhipu":
      return providersApi.getZhipuConfigs();
    case "deepseek":
      return providersApi.getDeepSeekConfigs();
    case "minimax":
      return providersApi.getMiniMaxConfigs();
    case "typesafe":
      return providersApi.getTypeSafeConfigs();
  }
}

async function saveChannelConfigs(
  channel: Sub2ApiProviderTabId,
  items: Sub2ApiKeyConfig[],
): Promise<void> {
  switch (channel) {
    case "zhipu":
      await providersApi.saveZhipuConfigs(items);
      return;
    case "deepseek":
      await providersApi.saveDeepSeekConfigs(items);
      return;
    case "minimax":
      await providersApi.saveMiniMaxConfigs(items);
      return;
    case "typesafe":
      await providersApi.saveTypeSafeConfigs(items);
      return;
  }
}

interface Sub2ApiChannelPanelProps {
  channel: Sub2ApiProviderTabId;
  canWrite: boolean;
  onCountChange?: (channel: Sub2ApiProviderTabId, count: number) => void;
}

export function Sub2ApiChannelPanel({
  channel,
  canWrite,
  onCountChange,
}: Sub2ApiChannelPanelProps) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [items, setItems] = useState<Sub2ApiKeyConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const supportsMultiProtocol = channel !== "typesafe";

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchChannelConfigs(channel);
      setItems(list);
      onCountChange?.(channel, list.length);
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("providers.load_failed"),
      });
    } finally {
      setLoading(false);
    }
  }, [channel, notify, onCountChange, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateRow = (index: number, patch: Partial<Sub2ApiKeyConfig>) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? carryRawRecord({ ...row, ...patch }, row) : row)),
    );
  };

  const addRow = () => {
    setItems((prev) => [
      ...prev,
      {
        apiKey: "",
        ...(supportsMultiProtocol ? { apiProtocol: "adaptive" as const } : {}),
      },
    ]);
  };

  const removeRow = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    const cleaned = items.filter((row) => row.apiKey.trim().length > 0);
    setSaving(true);
    try {
      await saveChannelConfigs(channel, cleaned);
      const fresh = await fetchChannelConfigs(channel);
      setItems(fresh);
      onCountChange?.(channel, fresh.length);
      notify({ type: "success", message: t("providers.saved") });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("providers.save_failed"),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title={t(`ai_providers.${channel}.title`)}
      description={t(`ai_providers.${channel}.description`)}
      className="flex h-full min-h-0 flex-col"
      bodyClassName="min-h-0 flex flex-1 flex-col gap-4 overflow-y-auto pr-1"
      actions={
        canWrite ? (
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={addRow} disabled={loading || saving}>
              <Plus size={14} />
              {t("ai_providers.sub2api_common.add_key")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleSave()}
              disabled={loading || saving}
            >
              <Save size={14} />
              {t("providers.save")}
            </Button>
          </div>
        ) : null
      }
    >
      {channel === "typesafe" ? (
        <p className="text-xs text-sn-label2">{t("ai_providers.typesafe.endpoint_hint")}</p>
      ) : null}

      {items.length === 0 ? (
        <p className="text-sm text-sn-label3">{t("ai_providers.sub2api_common.empty")}</p>
      ) : (
        <div className="space-y-5">
          {items.map((row, idx) => (
            <div key={row.id ?? `row-${idx}`} className="space-y-3 pt-2">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="md:col-span-3">
                  <TextInput
                    value={row.name ?? ""}
                    disabled={!canWrite}
                    onChange={(e) => updateRow(idx, { name: e.currentTarget.value })}
                    placeholder={t("ai_providers.sub2api_common.name_placeholder")}
                  />
                </div>
                <div className="md:col-span-4">
                  <TextInput
                    value={row.apiKey}
                    disabled={!canWrite}
                    onChange={(e) => updateRow(idx, { apiKey: e.currentTarget.value })}
                    placeholder={t("ai_providers.sub2api_common.api_key_placeholder")}
                  />
                </div>
                <div className="md:col-span-3">
                  <TextInput
                    value={row.baseUrl ?? ""}
                    disabled={!canWrite}
                    onChange={(e) => updateRow(idx, { baseUrl: e.currentTarget.value })}
                    placeholder={t("ai_providers.sub2api_common.base_url_placeholder")}
                  />
                </div>
                <div className="md:col-span-2 flex items-center justify-between gap-2">
                  <TextInput
                    value={row.prefix ?? ""}
                    disabled={!canWrite}
                    onChange={(e) => updateRow(idx, { prefix: e.currentTarget.value })}
                    placeholder={t("ai_providers.sub2api_common.prefix_placeholder")}
                  />
                  {canWrite ? (
                    <Button
                      variant="ghost-danger"
                      size="sm"
                      onClick={() => removeRow(idx)}
                      aria-label={t("common.delete")}
                    >
                      <Trash2 size={14} />
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {supportsMultiProtocol ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-sn-label2">
                      {t(`ai_providers.${channel}.protocol_label`)}
                    </span>
                    <SegmentedControl
                      ariaLabel={t(`ai_providers.${channel}.protocol_label`)}
                      size="sm"
                      value={row.apiProtocol ?? "adaptive"}
                      onChange={(next) =>
                        updateRow(idx, { apiProtocol: next as Sub2ApiProtocol })
                      }
                      options={PROTOCOL_OPTIONS}
                    />
                  </div>
                ) : null}
                <ToggleSwitch
                  label={t("common.enabled", { defaultValue: "Enabled" })}
                  checked={row.disabled !== true}
                  onCheckedChange={(enabled) => updateRow(idx, { disabled: !enabled })}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
