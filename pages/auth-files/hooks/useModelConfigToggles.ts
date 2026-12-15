import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { modelsApi, type ModelConfigRow } from "@code-proxy/api-client";

const keyOf = (id: string) => id.trim().toLowerCase();

export interface ModelConfigToggles {
  /** Enabled flag per model id (lower-cased), for the models the tenant library holds. */
  enabledById: Map<string, boolean>;
  /** True once the library has answered, so the tab can tell "off" from "unknown". */
  loaded: boolean;
  loading: boolean;
  /** Id of the model whose write is in flight. */
  pendingId: string | null;
  /** Last write failure, shown inline: this tab renders outside any toast host. */
  error: string | null;
  toggle: (modelId: string) => void;
}

/**
 * Enable/disable switches for the account detail's model tab.
 *
 * The switch is the tenant model library's `enabled` flag — the same one the
 * Models page writes — because that is the only per-model on/off the backend
 * has: an OAuth account has no per-account model list. Flipping it here changes
 * the model for every channel in the tenant, which is why the tab says so
 * rather than implying it is scoped to this account.
 *
 * Rows are kept raw and PUT back untouched apart from `enabled`, so prices and
 * modalities survive the round trip. The list is read with scope=all rather
 * than scope=active: active drops the vendor-synced openrouter/seed rows that
 * enabled Devin catalog models live in, which left most rows without a switch.
 * A model with no library row still gets no switch; inventing a row from the
 * provider catalog would create a price-less entry and blank its cost.
 */
export function useModelConfigToggles(detailFileKey: string | null): ModelConfigToggles {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Map<string, ModelConfigRow>>(new Map());
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoaded(false);
    void modelsApi
      .getModelConfigRows("all")
      .then((list) => {
        if (cancelled) return;
        setRows(new Map(list.map((row) => [keyOf(row.id), row] as const)));
      })
      .catch(() => {
        if (!cancelled) setRows(new Map());
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [detailFileKey]);

  const enabledById = useMemo(() => {
    const map = new Map<string, boolean>();
    rows.forEach((row, key) => map.set(key, row.enabled !== false));
    return map;
  }, [rows]);

  const applyEnabled = useCallback((key: string, enabled: boolean) => {
    setRows((current) => {
      const row = current.get(key);
      if (!row) return current;
      const next = new Map(current);
      next.set(key, { ...row, enabled });
      return next;
    });
  }, []);

  const toggle = useCallback(
    (modelId: string) => {
      const key = keyOf(modelId);
      const row = rowsRef.current.get(key);
      if (!row || pendingId) return;
      const next = row.enabled === false;
      // Optimistic: the switch should move under the finger, and a failed write
      // puts it straight back.
      applyEnabled(key, next);
      setPendingId(key);
      setError(null);
      void modelsApi
        .setModelConfigEnabled(row, next, "active")
        .catch((cause: unknown) => {
          applyEnabled(key, row.enabled !== false);
          setError(
            cause instanceof Error && cause.message
              ? cause.message
              : t("auth_files.detail_models_toggle_failed"),
          );
        })
        .finally(() => setPendingId(null));
    },
    [applyEnabled, pendingId, t],
  );

  return { enabledById, loaded, loading, pendingId, error, toggle };
}