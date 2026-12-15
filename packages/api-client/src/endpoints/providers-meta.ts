import { apiClient } from "../client/client";
import type { ProviderSimpleConfig } from "../dto/types";
import { rememberChannelCoolingSupport, readDisableCooling } from "./channel-cooling";
import {
  extractArrayPayload,
  isRecord,
  normalizeExcludedModels,
  normalizeHeaders,
  normalizeModels,
  normalizeString,
  serializeMetaKey,
} from "./helpers";
import { withRawRecord } from "./provider-raw";

const isOauthBackedMetaRow = (item: Record<string, unknown>): boolean => {
  const accountType = normalizeString(item.account_type ?? item.accountType)?.toLowerCase();
  if (accountType === "oauth") return true;
  const runtimeOnly = item.runtime_only ?? item.runtimeOnly;
  return (
    runtimeOnly === true ||
    (typeof runtimeOnly === "string" && runtimeOnly.trim().toLowerCase() === "true")
  );
};

export const metaProvidersApi = {
  async getMetaConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/meta-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "meta-api-key");
    return list
      .map((item) => {
        if (!isRecord(item) || isOauthBackedMetaRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl)?.replace(/\/+$/g, "") ||
          "https://api.meta.ai/v1";
        const proxyUrl = normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId = normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(item.disabled === true ? { disabled: true } : {}),
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          baseUrl,
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveMetaConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/meta-api-key",
      configs.map((item) => serializeMetaKey(item)),
    ),

  deleteMetaConfig: (apiKey: string) =>
    apiClient.delete("/meta-api-key", undefined, { params: { "api-key": apiKey } }),
};
