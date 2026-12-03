import { ResourceSharingModal } from "@features/resource-sharing";
import type { ProviderSharingState } from "../hooks/useProviderSharing";

/** 系统租户视角：一个供应商条目的平台共享设置。 */
export function ProviderSharingDialog({ sharing }: { sharing: ProviderSharingState }) {
  return (
    <ResourceSharingModal
      open={sharing.target !== null}
      kind="provider"
      resourceName={sharing.target?.name}
      value={sharing.target?.sharing ?? null}
      tenants={sharing.tenants.tenants}
      tenantsLoading={sharing.tenants.loading}
      tenantsError={sharing.tenants.error}
      saving={sharing.saving}
      onSave={(input) => void sharing.save(input)}
      onClose={sharing.close}
    />
  );
}
