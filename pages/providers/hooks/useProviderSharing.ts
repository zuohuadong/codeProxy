import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  isApiClientError,
  NO_SHARING_CAPABILITY,
  providersSharingApi,
  type ResourceSharing,
  type ResourceSharingCapability,
  type ResourceSharingInput,
  type SharedProviderKind,
  type SharedProvidersView,
} from "@code-proxy/api-client";
import { useToast } from "@code-proxy/ui";
import { useSharingTenants } from "@features/resource-sharing";

export interface ProviderSharingTarget {
  kind: SharedProviderKind;
  id: string;
  /** 卡片标题，弹窗标题沿用同一个名字。 */
  name: string;
  sharing: ResourceSharing | null;
}

/**
 * AI 供应商页的平台共享：系统租户视角给每个条目共享设置，被授权租户视角只读展示共享条目。
 *
 * 共享视图和列表分开加载：旧后端没有 /providers/shared，读失败只按「不支持」降级，
 * 不能让整个页面的列表跟着报错。共享条目也只存在这里，不进各标签页的列表状态——
 * 列表是整表 PUT 的来源。
 */
export function useProviderSharing() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [view, setView] = useState<SharedProvidersView | null>(null);
  const capability: ResourceSharingCapability = view?.sharing ?? NO_SHARING_CAPABILITY;
  const manageable = capability.supported && capability.manageable;
  const tenants = useSharingTenants(manageable);
  const [target, setTarget] = useState<ProviderSharingTarget | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await providersSharingApi.getSharedProviders());
    } catch (error) {
      setView(null);
      if (isApiClientError(error) && error.status >= 500) {
        notify({ type: "error", message: error.message });
      }
    }
  }, [notify]);

  const sharingByResource = useMemo(() => {
    const map = new Map<string, ResourceSharing>();
    for (const resource of view?.resources ?? []) {
      if (resource.sharing) map.set(resource.resourceId, resource.sharing);
    }
    return map;
  }, [view]);

  const sharingFor = useCallback(
    (kind: SharedProviderKind, id: string | undefined): ResourceSharing | null =>
      id ? (sharingByResource.get(`${kind}:${id}`) ?? null) : null,
    [sharingByResource],
  );

  const open = useCallback(
    (kind: SharedProviderKind, id: string | undefined, name: string) => {
      if (!id) return;
      setTarget({ kind, id, name, sharing: sharingFor(kind, id) });
    },
    [sharingFor],
  );

  const close = useCallback(() => setTarget(null), []);

  const save = useCallback(
    async (input: ResourceSharingInput) => {
      if (!target) return;
      setSaving(true);
      try {
        const sharing = await providersSharingApi.updateProviderSharing(
          target.kind,
          target.id,
          input,
        );
        notify({
          type: "success",
          message: sharing
            ? t("resource_sharing.sharing_saved", { name: target.name })
            : t("resource_sharing.sharing_cleared", { name: target.name }),
        });
        setTarget(null);
        await load();
      } catch (error) {
        notify({
          type: "error",
          message: error instanceof Error ? error.message : t("common.error"),
        });
      } finally {
        setSaving(false);
      }
    },
    [load, notify, t, target],
  );

  return {
    capability,
    manageable,
    tenants,
    target,
    open,
    close,
    saving,
    save,
    sharingFor,
    load,
    sharedItems: view?.shared,
  };
}

export type ProviderSharingState = ReturnType<typeof useProviderSharing>;
