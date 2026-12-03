import { apiClient } from "../client/client";
import type { ProviderModel } from "../dto/types";
import { isRecord, normalizeExcludedModels, normalizeModels, normalizeString } from "./helpers";
import {
  normalizeResourceSharing,
  normalizeSharingCapability,
  toSharingRequestBody,
  type ResourceSharing,
  type ResourceSharingCapability,
  type ResourceSharingInput,
} from "./resource-sharing";

/**
 * AI 供应商条目的平台共享：GET /providers/shared 与 PUT /providers/:kind/:id/sharing。
 * 与 providers.ts 分开，那一文件已到大小门禁；这里的类型也只有共享视图用。
 */

/** 可以共享的供应商类型，与页面标签页 ID 一致。 */
export const SHARED_PROVIDER_KINDS = [
  "gemini",
  "claude",
  "codex",
  "opencode-go",
  "cline",
  "ollama-cloud",
  "commandcode",
  "vertex",
  "bedrock",
  "openai",
] as const;

export type SharedProviderKind = (typeof SHARED_PROVIDER_KINDS)[number];

export const isSharedProviderKind = (value: unknown): value is SharedProviderKind =>
  typeof value === "string" &&
  (SHARED_PROVIDER_KINDS as readonly string[]).includes(value);

/** 系统租户视角：一个可共享的条目及其共享设置。 */
export interface SharedProviderResource {
  /** 后端授权表的键：`kind:id`。 */
  resourceId: string;
  kind: SharedProviderKind;
  id: string;
  name: string;
  sharing: ResourceSharing | null;
}

/**
 * 被授权租户看到的一条共享条目。后端已把凭据换成 `****`、去掉了 headers，
 * 这里只挑卡片要显示的字段，不把原样记录带进页面状态。
 */
export interface SharedProviderItem {
  id: string;
  kind: SharedProviderKind;
  name: string;
  /** 卡片标题：名称，Vertex 用前缀，都没有就用 ID。 */
  label: string;
  /** 后端脱敏后的密钥占位；Bedrock SIGv4 条目是 access-key-id 的占位。 */
  apiKey: string;
  baseUrl?: string;
  prefix?: string;
  proxyUrl?: string;
  models: ProviderModel[];
  excludedModels: string[];
  disabled: boolean;
  /** OpenAI 兼容渠道的密钥条数；其它类型为 0。 */
  apiKeyEntryCount: number;
}

export interface SharedProvidersView {
  sharing: ResourceSharingCapability;
  /** 系统租户视角：每个条目的共享设置；其它视角为空。 */
  resources: SharedProviderResource[];
  /** 被授权租户视角：按类型分组的共享条目；系统租户视角全为空。 */
  shared: Record<SharedProviderKind, SharedProviderItem[]>;
}

const normalizeSharedProviderResource = (raw: unknown): SharedProviderResource | null => {
  if (!isRecord(raw)) return null;
  const kind = normalizeString(raw.kind);
  const id = normalizeString(raw.id);
  if (!isSharedProviderKind(kind) || !id) return null;
  return {
    resourceId: normalizeString(raw.resource_id ?? raw.resourceId) ?? `${kind}:${id}`,
    kind,
    id,
    name: normalizeString(raw.name) ?? "",
    sharing: normalizeResourceSharing(raw.sharing),
  };
};

const normalizeSharedProviderItem = (
  kind: SharedProviderKind,
  raw: unknown,
): SharedProviderItem | null => {
  if (!isRecord(raw)) return null;
  const id = normalizeString(raw.id);
  if (!id) return null;
  const name = normalizeString(raw.name) ?? "";
  const prefix = normalizeString(raw.prefix) ?? undefined;
  const apiKeyEntries = raw["api-key-entries"] ?? raw.apiKeyEntries;
  return {
    id,
    kind,
    name,
    label: name || prefix || id,
    apiKey:
      normalizeString(raw["api-key"]) ??
      normalizeString(raw["access-key-id"]) ??
      "",
    baseUrl: normalizeString(raw["base-url"] ?? raw.baseUrl) ?? undefined,
    prefix,
    proxyUrl: normalizeString(raw["proxy-url"] ?? raw.proxyUrl) ?? undefined,
    models: normalizeModels(raw.models) ?? [],
    excludedModels: normalizeExcludedModels(raw["excluded-models"]) ?? [],
    disabled: raw.disabled === true,
    apiKeyEntryCount: Array.isArray(apiKeyEntries) ? apiKeyEntries.length : 0,
  };
};

export const providersSharingApi = {
  /**
   * GET /providers/shared：平台共享的供应商条目。系统租户视角拿到每个条目的共享设置；
   * 被授权租户拿到共享给它的条目（后端已脱敏，密钥只会是 `****`）。
   * 旧后端没有这个接口，调用方按 `sharing.supported === false` 降级。
   */
  async getSharedProviders(): Promise<SharedProvidersView> {
    const data = await apiClient.get("/providers/shared");
    const record = isRecord(data) ? data : {};
    const sharing = normalizeSharingCapability(record.sharing);
    const resources: SharedProviderResource[] = [];
    if (sharing.supported && Array.isArray(record.resources)) {
      for (const raw of record.resources) {
        const resource = normalizeSharedProviderResource(raw);
        if (resource) resources.push(resource);
      }
    }
    const rawShared = sharing.supported && isRecord(record.shared) ? record.shared : {};
    const shared = {} as Record<SharedProviderKind, SharedProviderItem[]>;
    for (const kind of SHARED_PROVIDER_KINDS) {
      const entries = rawShared[kind];
      shared[kind] = Array.isArray(entries)
        ? entries
            .map((entry) => normalizeSharedProviderItem(kind, entry))
            .filter((entry): entry is SharedProviderItem => entry !== null)
        : [];
    }
    return { sharing, resources, shared };
  },

  /**
   * PUT /providers/:kind/:id/sharing：设置一个供应商条目共享给谁。
   * `all` 与 `tenantIds` 都为空表示取消共享。返回更新后的设置。
   */
  async updateProviderSharing(
    kind: SharedProviderKind,
    id: string,
    input: ResourceSharingInput,
  ): Promise<ResourceSharing | null> {
    const data = await apiClient.put<{ sharing?: unknown }>(
      `/providers/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/sharing`,
      toSharingRequestBody(input),
    );
    return normalizeResourceSharing(data?.sharing);
  },
};
