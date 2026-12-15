import { apiClient } from "../client/client";
import type { ProviderSimpleConfig } from "../dto/types";
import { readDisableCooling, rememberChannelCoolingSupport } from "./channel-cooling";
import {
  extractArrayPayload,
  isRecord,
  normalizeExcludedModels,
  normalizeHeaders,
  normalizeModels,
  normalizeString,
  serializeGeminiKey,
  serializeMetaKey,
} from "./helpers";
import { withRawRecord } from "./provider-raw";

const isOauthBackedRow = (item: Record<string, unknown>): boolean => {
  const accountType = normalizeString(item.account_type ?? item.accountType)?.toLowerCase();
  if (accountType === "oauth") return true;
  const runtimeOnly = item.runtime_only ?? item.runtimeOnly;
  return (
    runtimeOnly === true ||
    (typeof runtimeOnly === "string" && runtimeOnly.trim().toLowerCase() === "true")
  );
};

const parseSimpleKeyList = (
  data: unknown,
  listKey: string,
  defaultBaseUrl?: string,
): ProviderSimpleConfig[] => {
  rememberChannelCoolingSupport(data);
  const list = extractArrayPayload(data, listKey);
  return list
    .map((item) => {
      if (!isRecord(item) || isOauthBackedRow(item)) return null;
      const id = normalizeString(item.id) ?? undefined;
      const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
      if (!apiKey) return null;
      const name = normalizeString(item.name) ?? undefined;
      const prefix = normalizeString(item.prefix) ?? undefined;
      const rawBase = normalizeString(item["base-url"] ?? item.baseUrl)?.replace(/\/+$/g, "");
      const baseUrl = rawBase || defaultBaseUrl;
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
        ...(baseUrl ? { baseUrl } : {}),
        ...(proxyUrl ? { proxyUrl } : {}),
        ...(proxyId ? { proxyId } : {}),
        ...(headers ? { headers } : {}),
        ...(models ? { models } : {}),
        ...(excludedModels ? { excludedModels } : {}),
        ...readDisableCooling(item),
      });
    })
    .filter(Boolean) as ProviderSimpleConfig[];
};

export const xaiProvidersApi = {
  async getXaiConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/xai-api-key");
    return parseSimpleKeyList(data, "xai-api-key", "https://api.x.ai/v1");
  },

  saveXaiConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/xai-api-key",
      configs.map((item) => serializeMetaKey(item)),
    ),

  deleteXaiConfig: (apiKey: string) =>
    apiClient.delete("/xai-api-key", undefined, { params: { "api-key": apiKey } }),
};

export const interactionsProvidersApi = {
  async getInteractionsConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/interactions-api-key");
    return parseSimpleKeyList(data, "interactions-api-key") as ProviderSimpleConfig[];
  },

  saveInteractionsConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/interactions-api-key",
      configs.map((item) => serializeGeminiKey(item)),
    ),

  deleteInteractionsConfig: (apiKey: string) =>
    apiClient.delete("/interactions-api-key", undefined, { params: { "api-key": apiKey } }),
};
