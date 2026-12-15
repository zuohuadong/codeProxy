import { apiClient } from "../client/client";
import type { ProviderSimpleConfig, Sub2ApiKeyConfig, Sub2ApiProtocol } from "../dto/types";
import {
  readDisableCooling,
  rememberChannelCoolingSupport,
  writeDisableCooling,
} from "./channel-cooling";
import {
  extractArrayPayload,
  isRecord,
  normalizeExcludedModels,
  normalizeHeaders,
  normalizeModels,
  normalizeString,
  serializeHeaders,
  serializeModels,
} from "./helpers";
import {
  PROVIDER_NESTED_LISTS,
  SUB2API_MULTI_PROTOCOL_WIRE_KEYS,
  TYPESAFE_KEY_WIRE_KEYS,
} from "./provider-fields";
import { mergeUnmodeledRecord, withRawRecord } from "./provider-raw";

const VALID_PROTOCOLS = new Set<Sub2ApiProtocol>([
  "adaptive",
  "openai",
  "responses",
  "anthropic",
]);

export const normalizeSub2ApiProtocol = (value: unknown): Sub2ApiProtocol | undefined => {
  const raw = normalizeString(value)?.toLowerCase();
  if (!raw) return undefined;
  if (raw === "openai-responses") return "responses";
  if (raw === "claude" || raw === "messages") return "anthropic";
  if (raw === "chat" || raw === "chat-completions") return "openai";
  return VALID_PROTOCOLS.has(raw as Sub2ApiProtocol) ? (raw as Sub2ApiProtocol) : undefined;
};

const isOauthBackedRow = (item: Record<string, unknown>): boolean => {
  const accountType = normalizeString(item.account_type ?? item.accountType)?.toLowerCase();
  if (accountType === "oauth") return true;
  const runtimeOnly = item.runtime_only ?? item.runtimeOnly;
  return (
    runtimeOnly === true ||
    (typeof runtimeOnly === "string" && runtimeOnly.trim().toLowerCase() === "true")
  );
};

const modelAccessExcluded = (models?: string[]) =>
  Array.isArray(models)
    ? models.some((m) => String(m ?? "").trim() === "*")
      ? ["*"]
      : []
    : undefined;

type SerializeOptions = {
  includeApiKey?: boolean;
  keepUnmodeled?: boolean;
};

const buildBaseKeyPayload = (
  config: ProviderSimpleConfig,
  options: SerializeOptions,
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  if (options.includeApiKey !== false) payload["api-key"] = config.apiKey;
  if (config.disabled !== undefined) payload.disabled = config.disabled;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models) payload.models = models;
  const excludedModels = modelAccessExcluded(config.excludedModels);
  if (excludedModels !== undefined) payload["excluded-models"] = excludedModels;
  writeDisableCooling(payload, config.disableCooling);
  return payload;
};

export const serializeSub2ApiMultiProtocolKey = (
  config: Sub2ApiKeyConfig,
  options: SerializeOptions = {},
): Record<string, unknown> => {
  const payload = buildBaseKeyPayload(config, options);
  const protocol = normalizeSub2ApiProtocol(config.apiProtocol);
  if (protocol) payload["api-protocol"] = protocol;
  return options.keepUnmodeled === false
    ? payload
    : mergeUnmodeledRecord(payload, config, SUB2API_MULTI_PROTOCOL_WIRE_KEYS, PROVIDER_NESTED_LISTS);
};

export const serializeTypeSafeKey = (
  config: ProviderSimpleConfig,
  options: SerializeOptions = {},
): Record<string, unknown> => {
  const payload = buildBaseKeyPayload(config, options);
  return options.keepUnmodeled === false
    ? payload
    : mergeUnmodeledRecord(payload, config, TYPESAFE_KEY_WIRE_KEYS, PROVIDER_NESTED_LISTS);
};

const parseSub2ApiKeyList = (
  data: unknown,
  listKey: string,
  defaultBaseUrl: string,
  allowProtocol: boolean,
): Sub2ApiKeyConfig[] => {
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
      const apiProtocol = allowProtocol
        ? normalizeSub2ApiProtocol(item["api-protocol"] ?? item.apiProtocol)
        : undefined;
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
        ...(apiProtocol ? { apiProtocol } : {}),
        ...readDisableCooling(item),
      });
    })
    .filter(Boolean) as Sub2ApiKeyConfig[];
};

export const zhipuProvidersApi = {
  async getZhipuConfigs(): Promise<Sub2ApiKeyConfig[]> {
    const data = await apiClient.get("/zhipu-api-key");
    return parseSub2ApiKeyList(
      data,
      "zhipu-api-key",
      "https://open.bigmodel.cn/api/coding/paas/v4",
      true,
    );
  },
  saveZhipuConfigs: (configs: Sub2ApiKeyConfig[]) =>
    apiClient.put("/zhipu-api-key", configs.map((c) => serializeSub2ApiMultiProtocolKey(c))),
  updateZhipuConfig: (index: number, value: Sub2ApiKeyConfig) =>
    apiClient.patch("/zhipu-api-key", {
      index,
      value: serializeSub2ApiMultiProtocolKey(value, { includeApiKey: false, keepUnmodeled: false }),
    }),
  deleteZhipuConfig: (apiKey: string) =>
    apiClient.delete("/zhipu-api-key", undefined, { params: { "api-key": apiKey } }),
};

export const deepseekProvidersApi = {
  async getDeepSeekConfigs(): Promise<Sub2ApiKeyConfig[]> {
    const data = await apiClient.get("/deepseek-api-key");
    return parseSub2ApiKeyList(data, "deepseek-api-key", "https://api.deepseek.com", true);
  },
  saveDeepSeekConfigs: (configs: Sub2ApiKeyConfig[]) =>
    apiClient.put("/deepseek-api-key", configs.map((c) => serializeSub2ApiMultiProtocolKey(c))),
  updateDeepSeekConfig: (index: number, value: Sub2ApiKeyConfig) =>
    apiClient.patch("/deepseek-api-key", {
      index,
      value: serializeSub2ApiMultiProtocolKey(value, { includeApiKey: false, keepUnmodeled: false }),
    }),
  deleteDeepSeekConfig: (apiKey: string) =>
    apiClient.delete("/deepseek-api-key", undefined, { params: { "api-key": apiKey } }),
};

export const minimaxProvidersApi = {
  async getMiniMaxConfigs(): Promise<Sub2ApiKeyConfig[]> {
    const data = await apiClient.get("/minimax-api-key");
    return parseSub2ApiKeyList(data, "minimax-api-key", "https://api.minimax.io/v1", true);
  },
  saveMiniMaxConfigs: (configs: Sub2ApiKeyConfig[]) =>
    apiClient.put("/minimax-api-key", configs.map((c) => serializeSub2ApiMultiProtocolKey(c))),
  updateMiniMaxConfig: (index: number, value: Sub2ApiKeyConfig) =>
    apiClient.patch("/minimax-api-key", {
      index,
      value: serializeSub2ApiMultiProtocolKey(value, { includeApiKey: false, keepUnmodeled: false }),
    }),
  deleteMiniMaxConfig: (apiKey: string) =>
    apiClient.delete("/minimax-api-key", undefined, { params: { "api-key": apiKey } }),
};

export const typesafeProvidersApi = {
  async getTypeSafeConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/typesafe-api-key");
    return parseSub2ApiKeyList(data, "typesafe-api-key", "https://api.typesafe.ai", false);
  },
  saveTypeSafeConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put("/typesafe-api-key", configs.map((c) => serializeTypeSafeKey(c))),
  updateTypeSafeConfig: (index: number, value: ProviderSimpleConfig) =>
    apiClient.patch("/typesafe-api-key", {
      index,
      value: serializeTypeSafeKey(value, { includeApiKey: false, keepUnmodeled: false }),
    }),
  deleteTypeSafeConfig: (apiKey: string) =>
    apiClient.delete("/typesafe-api-key", undefined, { params: { "api-key": apiKey } }),
};

export const sub2apiProvidersApi = {
  ...zhipuProvidersApi,
  ...deepseekProvidersApi,
  ...minimaxProvidersApi,
  ...typesafeProvidersApi,
};
