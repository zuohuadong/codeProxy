import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { authFilesApi, modelsApi, type AuthFileItem } from "@code-proxy/api-client";
import { matchesModelPattern } from "@code-proxy/domain";

const keyOf = (id: string) => id.trim().toLowerCase();

const normalizePatterns = (patterns: string[] | undefined): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const pattern of patterns ?? []) {
    const trimmed = pattern.trim().toLowerCase();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out.sort();
};

export interface ModelConfigToggles {
  /** Effective per-account state: not excluded on this account and not globally disabled. */
  isEnabled: (modelId: string) => boolean;
  /** True when this account excludes the model (per-account excluded_models). */
  isExcluded: (modelId: string) => boolean;
  /** True when the tenant model library disabled the model for every channel. */
  isLibraryDisabled: (modelId: string) => boolean;
  loading: boolean;
  loaded: boolean;
  /** Model id whose write is in flight. */
  pendingId: string | null;
  /** Last write failure, shown inline: this tab renders outside any toast host. */
  error: string | null;
  toggle: (modelId: string) => void;
}

/**
 * Enable/disable switches for one upstream account's model list.
 *
 * The switches write the auth file's own `excluded_models` metadata, which the
 * backend merges with the provider-level `oauth-excluded-models` list when it
 * registers this credential. Turning a model off therefore affects only this
 * upstream account, not other accounts or channels sharing the same model id.
 *
 * The tenant model library's global `enabled` flag still applies on top: a
 * model disabled there is locked off here (the switch is disabled), because
 * library disablement removes the model before per-account exclusions are
 * applied. Older rows whose model has no library entry stay toggleable.
 */
export function useModelConfigToggles(
  detailFile: Pick<AuthFileItem, "name" | "excluded_models"> | null,
): ModelConfigToggles {
  const { t } = useTranslation();
  const fileName = detailFile?.name ?? null;
  const initialExcluded = useMemo(
    () => normalizePatterns(detailFile?.excluded_models),
    [detailFile?.excluded_models],
  );
  const [excluded, setExcluded] = useState<string[]>(initialExcluded);
  const [libraryDisabledIds, setLibraryDisabledIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const excludedRef = useRef(excluded);
  excludedRef.current = excluded;
  const libraryDisabledRef = useRef(libraryDisabledIds);
  libraryDisabledRef.current = libraryDisabledIds;
  const initialExcludedKey = initialExcluded.join(",");

  // The auth file list supplies the per-account list on open; resync when the
  // modal moves to another file or the list refreshes with new exclusions.
  useEffect(() => {
    setExcluded(initialExcluded);
    setError(null);
  }, [fileName, initialExcludedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fileName) return;
    let cancelled = false;
    setLoading(true);
    setLoaded(false);
    void modelsApi
      .getModelConfigRows("all")
      .then((rows) => {
        if (cancelled) return;
        const disabled = new Set<string>();
        rows.forEach((row) => {
          if (row.enabled === false) disabled.add(keyOf(row.id));
        });
        setLibraryDisabledIds(disabled);
      })
      .catch(() => {
        if (!cancelled) setLibraryDisabledIds(new Set());
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [fileName]);

  const isExcluded = useCallback(
    (modelId: string) => excluded.some((pattern) => matchesModelPattern(modelId, pattern)),
    [excluded],
  );

  const isLibraryDisabled = useCallback(
    (modelId: string) => libraryDisabledIds.has(keyOf(modelId)),
    [libraryDisabledIds],
  );

  const isEnabled = useCallback(
    (modelId: string) => !isLibraryDisabled(modelId) && !isExcluded(modelId),
    [isExcluded, isLibraryDisabled],
  );

  const toggle = useCallback(
    (modelId: string) => {
      if (!fileName || pendingId) return;
      const key = keyOf(modelId);
      if (!key || libraryDisabledRef.current.has(key)) return;
      const current = excludedRef.current;
      const wasExcluded = current.some((pattern) => matchesModelPattern(modelId, pattern));
      // Turning off adds this exact id; turning on drops every pattern that
      // matches it (including a wildcard), since one switch controls the id.
      const next = normalizePatterns(
        wasExcluded
          ? current.filter((pattern) => !matchesModelPattern(modelId, pattern))
          : [...current, key],
      );
      setExcluded(next);
      setPendingId(key);
      setError(null);
      void authFilesApi
        .patchFields({ name: fileName, excluded_models: next })
        .catch((cause: unknown) => {
          setExcluded(current);
          setError(
            cause instanceof Error && cause.message
              ? cause.message
              : t("auth_files.detail_models_toggle_failed"),
          );
        })
        .finally(() => setPendingId(null));
    },
    [fileName, pendingId, t],
  );

  return {
    isEnabled,
    isExcluded,
    isLibraryDisabled,
    loading,
    loaded,
    pendingId,
    error,
    toggle,
  };
}
