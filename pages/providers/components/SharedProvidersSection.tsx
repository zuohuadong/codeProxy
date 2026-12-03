import { useTranslation } from "react-i18next";
import { Share2 } from "@code-proxy/ui/icons";
import type { SharedProviderItem } from "@code-proxy/api-client";
import { entityCardGridClass } from "@code-proxy/ui";
import { SharingNoticeBadge } from "@features/resource-sharing";
import { ProviderCard } from "../ProviderCard";
import { ProviderModelChips } from "./ProviderModelChips";

/**
 * 被授权租户视角：系统租户共享给本租户的供应商条目，只读。
 *
 * 共享条目不进本租户的列表状态：列表是整表 PUT 的来源，混进去就会被复制成租户自己的一份。
 * 这里单独渲染，卡片上没有编辑、删除、开关和勾选，密钥只是后端给的占位。
 */
export function SharedProvidersSection({ items }: { items: SharedProviderItem[] }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;

  return (
    <section
      className="shrink-0 pt-4"
      aria-label={t("resource_sharing.shared_section_title")}
      data-testid="shared-providers-section"
    >
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-ink">
          {t("resource_sharing.shared_section_title")}
        </h3>
        <span className="text-xs text-ink-3">{t("resource_sharing.shared_section_desc")}</span>
      </div>
      <div className={entityCardGridClass({ columns: 3, dense: true })}>
        {items.map((item) => (
          <ProviderCard
            key={`${item.kind}:${item.id}`}
            title={item.label}
            enabled={!item.disabled}
            dimmed={item.disabled}
            dense
            headerExtra={
              <SharingNoticeBadge
                label={t("resource_sharing.shared_badge")}
                tooltip={t("resource_sharing.shared_badge_tooltip")}
                icon={<Share2 size={11} aria-hidden="true" />}
                testId="shared-provider-badge"
              />
            }
            header={
              <div className="space-y-1 text-xs text-ink-2">
                {item.apiKey ? (
                  <p className="truncate font-mono" title={item.apiKey}>
                    <span className="font-sans text-ink-3">{t("common.api_key")}:</span>{" "}
                    {item.apiKey}
                  </p>
                ) : null}
                {item.prefix ? (
                  <p className="truncate font-mono" title={`${t("common.prefix")}: ${item.prefix}`}>
                    {t("common.prefix")}: {item.prefix}
                  </p>
                ) : null}
                {item.baseUrl ? (
                  <p className="truncate font-mono" title={item.baseUrl}>
                    {item.baseUrl}
                  </p>
                ) : null}
                {item.proxyUrl ? (
                  <p className="truncate font-mono" title={item.proxyUrl}>
                    {item.proxyUrl}
                  </p>
                ) : null}
                {item.apiKeyEntryCount > 0 ? (
                  <p className="text-ink-3">
                    {t("resource_sharing.shared_key_entries", { count: item.apiKeyEntryCount })}
                  </p>
                ) : null}
              </div>
            }
          >
            <ProviderModelChips models={item.models} />
          </ProviderCard>
        ))}
      </div>
    </section>
  );
}
