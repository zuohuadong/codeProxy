import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  authFilesApi,
  oauthApi,
  routingConfigApi,
  type AuthFileItem,
} from "@code-proxy/api-client";
import { Button, Callout, TextInput, ToggleSwitch, toast } from "@code-proxy/ui";
import { ModalSettingRow, ModalSettingSection } from "./detail-modal/ModalSettingLayout";

interface CodexV8CapabilitiesPanelProps {
  detailFile: AuthFileItem;
  isCodex: boolean;
}

export function CodexV8CapabilitiesPanel({
  detailFile,
  isCodex,
}: CodexV8CapabilitiesPanelProps) {
  const { t } = useTranslation();
  const notify = (opts: { type: "success" | "error"; message: string }) =>
    opts.type === "success" ? toast.success(opts.message) : toast.error(opts.message);

  const authIndex =
    detailFile.auth_index != null
      ? String(detailFile.auth_index)
      : detailFile.authIndex != null
        ? String(detailFile.authIndex)
        : "";

  const [useSiwc, setUseSiwc] = useState(() => Boolean(detailFile.use_siwc));
  const [siwcStatus, setSiwcStatus] = useState<string>(
    () => String(detailFile.siwc_status ?? "off") || "off",
  );
  const [disableImageGen, setDisableImageGen] = useState(() =>
    Boolean(detailFile.disable_image_generation),
  );
  const [httpToWs, setHttpToWs] = useState(() => Boolean(detailFile.codex_http_to_ws));
  const [patchingField, setPatchingField] = useState<string | null>(null);

  const [siwcBindUrl, setSiwcBindUrl] = useState("");
  const [siwcState, setSiwcState] = useState("");
  const [siwcCallbackInput, setSiwcCallbackInput] = useState("");
  const [siwcBusy, setSiwcBusy] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState<string | null>(null);
  const [releasingSticky, setReleasingSticky] = useState(false);

  useEffect(() => {
    setUseSiwc(Boolean(detailFile.use_siwc));
    setSiwcStatus(String(detailFile.siwc_status ?? "off") || "off");
    setDisableImageGen(Boolean(detailFile.disable_image_generation));
    setHttpToWs(Boolean(detailFile.codex_http_to_ws));
    setSiwcBindUrl("");
    setSiwcState("");
    setSiwcCallbackInput("");
    setVerifySummary(null);
  }, [
    detailFile.codex_http_to_ws,
    detailFile.disable_image_generation,
    detailFile.name,
    detailFile.siwc_status,
    detailFile.use_siwc,
  ]);

  const refreshSiwcStatus = useCallback(async () => {
    if (!isCodex || !detailFile.name) return;
    try {
      const res = await oauthApi.getSiwcStatus({
        name: detailFile.name,
        ...(authIndex ? { authIndex } : {}),
      });
      if (res?.status) {
        setSiwcStatus(String(res.status));
      }
    } catch {
      // Older backends without SIWC return 404; degrade gracefully.
    }
  }, [authIndex, detailFile.name, isCodex]);

  useEffect(() => {
    void refreshSiwcStatus();
  }, [refreshSiwcStatus]);

  const patchToggle = async (
    key: "use_siwc" | "disable_image_generation" | "codex_http_to_ws",
    nextValue: boolean,
    rollback: () => void,
  ) => {
    setPatchingField(key);
    try {
      await authFilesApi.patchFields({
        name: detailFile.name,
        [key]: nextValue,
      });
      notify({ type: "success", message: t("auth_files.v8_field_saved") });
    } catch (err: unknown) {
      rollback();
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("common.save_failed"),
      });
    } finally {
      setPatchingField(null);
    }
  };

  const handleStartSiwcBind = async () => {
    setSiwcBusy(true);
    try {
      const res = await oauthApi.startSiwcBind({
        name: detailFile.name,
        ...(authIndex ? { authIndex } : {}),
      });
      if (res?.url) {
        setSiwcBindUrl(res.url);
        setSiwcState(res.state ?? "");
        window.open(res.url, "_blank", "noopener,noreferrer");
      }
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("auth_files.siwc_bind_failed"),
      });
    } finally {
      setSiwcBusy(false);
    }
  };

  const handleSubmitSiwcCallback = async () => {
    if (!siwcCallbackInput.trim()) return;
    setSiwcBusy(true);
    try {
      await oauthApi.submitCallback("codex", {
        redirectUrl: siwcCallbackInput.trim(),
        ...(siwcState ? { state: siwcState } : {}),
      });
      setSiwcBindUrl("");
      setSiwcCallbackInput("");
      await refreshSiwcStatus();
      notify({ type: "success", message: t("auth_files.siwc_bind_submitted") });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("auth_files.siwc_bind_failed"),
      });
    } finally {
      setSiwcBusy(false);
    }
  };

  const handleCancelSiwcSession = async () => {
    if (siwcState) {
      try {
        await oauthApi.cancelSession(siwcState);
      } catch {
        // ignore
      }
    }
    setSiwcBindUrl("");
    setSiwcState("");
    setSiwcCallbackInput("");
  };

  const handleVerifyAccount = async () => {
    setVerifying(true);
    setVerifySummary(null);
    try {
      const res = await authFilesApi.verifyAccount({
        name: detailFile.name,
        ...(authIndex ? { authIndex } : {}),
      });
      const summary = res.verified
        ? t("auth_files.verify_probe_ok", {
            model: res.model || "--",
            ms: res.latency_ms ?? 0,
          })
        : res.error || res.message || t("auth_files.verify_probe_failed");
      setVerifySummary(summary);
      notify({
        type: res.verified ? "success" : "error",
        message: summary,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("auth_files.verify_probe_failed");
      setVerifySummary(msg);
      notify({ type: "error", message: msg });
    } finally {
      setVerifying(false);
    }
  };

  const handleReleaseSticky = async () => {
    setReleasingSticky(true);
    try {
      await routingConfigApi.releaseSessionAffinity({
        name: detailFile.name,
        ...(authIndex ? { authIndex } : {}),
      });
      notify({ type: "success", message: t("auth_files.sticky_released_toast") });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("common.operation_failed"),
      });
    } finally {
      setReleasingSticky(false);
    }
  };

  const hasRenewalNotice = Boolean(
    detailFile.requires_sign_in ||
      detailFile.recovery_hint ||
      detailFile.refresh_error ||
      (detailFile.renewal_state && detailFile.renewal_state !== "healthy"),
  );

  const siwcBadgeLabel =
    siwcStatus === "valid"
      ? t("auth_files.siwc_status_valid")
      : siwcStatus === "invalid"
        ? t("auth_files.siwc_status_invalid")
        : t("auth_files.siwc_status_off");

  return (
    <ModalSettingSection title={t("auth_files.v8_section_title")}>
      {hasRenewalNotice ? (
        <div className="py-2">
          <Callout tone={detailFile.requires_sign_in ? "warning" : "neutral"}>
            <div className="space-y-1 text-xs">
              {detailFile.renewal_state ? (
                <p className="font-semibold">
                  {t("auth_files.renewal_state_label")}: {detailFile.renewal_state}
                </p>
              ) : null}
              {detailFile.recovery_hint ? <p>{detailFile.recovery_hint}</p> : null}
              {detailFile.refresh_error ? (
                <p className="font-mono text-2xs opacity-80">{detailFile.refresh_error}</p>
              ) : null}
            </div>
          </Callout>
        </div>
      ) : null}

      <ModalSettingRow
        testId="auth-file-verify-probe-row"
        label={t("auth_files.verify_probe_title")}
        description={verifySummary ?? t("auth_files.verify_probe_desc")}
        controlWidth="auto"
        control={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void handleVerifyAccount()}
            disabled={verifying}
          >
            {verifying ? t("auth_files.verify_probe_running") : t("auth_files.verify_probe_btn")}
          </Button>
        }
      />

      <ModalSettingRow
        testId="auth-file-release-sticky-row"
        label={t("auth_files.release_sticky_title")}
        description={t("auth_files.release_sticky_desc")}
        controlWidth="auto"
        control={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void handleReleaseSticky()}
            disabled={releasingSticky}
          >
            {t("auth_files.release_sticky_btn")}
          </Button>
        }
      />

      {isCodex ? (
        <>
          <ModalSettingRow
            testId="codex-siwc-bind-row"
            label={`${t("auth_files.siwc_title")} (${siwcBadgeLabel})`}
            description={t("auth_files.siwc_desc")}
            controlWidth="auto"
            control={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleStartSiwcBind()}
                  disabled={siwcBusy}
                >
                  {t("auth_files.siwc_bind_btn")}
                </Button>
                <ToggleSwitch
                  checked={useSiwc}
                  disabled={patchingField === "use_siwc"}
                  ariaLabel={t("auth_files.siwc_use_toggle")}
                  onCheckedChange={(checked: boolean) => {
                    setUseSiwc(checked);
                    void patchToggle("use_siwc", checked, () => setUseSiwc(!checked));
                  }}
                />
              </div>
            }
          >
            {siwcBindUrl ? (
              <div className="space-y-2 border-t border-sn-line/70 pt-3">
                <p className="text-xs text-sn-label3">{t("auth_files.siwc_paste_hint")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <TextInput
                      value={siwcCallbackInput}
                      onChange={(e) => setSiwcCallbackInput(e.currentTarget.value)}
                      placeholder="http://localhost:1455/auth/callback?code=..."
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void handleSubmitSiwcCallback()}
                    disabled={siwcBusy || !siwcCallbackInput.trim()}
                  >
                    {t("common.submit")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleCancelSiwcSession()}
                    disabled={siwcBusy}
                  >
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            ) : null}
          </ModalSettingRow>

          <ModalSettingRow
            testId="codex-disable-image-gen-row"
            label={t("auth_files.codex_disable_image_gen_title")}
            description={t("auth_files.codex_disable_image_gen_desc")}
            controlWidth="auto"
            control={
              <ToggleSwitch
                checked={disableImageGen}
                disabled={patchingField === "disable_image_generation"}
                ariaLabel={t("auth_files.codex_disable_image_gen_title")}
                onCheckedChange={(checked: boolean) => {
                  setDisableImageGen(checked);
                  void patchToggle("disable_image_generation", checked, () =>
                    setDisableImageGen(!checked),
                  );
                }}
              />
            }
          />

          <ModalSettingRow
            testId="codex-http-to-ws-row"
            label={t("auth_files.codex_http_to_ws_title")}
            description={t("auth_files.codex_http_to_ws_desc")}
            controlWidth="auto"
            control={
              <ToggleSwitch
                checked={httpToWs}
                disabled={patchingField === "codex_http_to_ws"}
                ariaLabel={t("auth_files.codex_http_to_ws_title")}
                onCheckedChange={(checked: boolean) => {
                  setHttpToWs(checked);
                  void patchToggle("codex_http_to_ws", checked, () => setHttpToWs(!checked));
                }}
              />
            }
          />
        </>
      ) : null}
    </ModalSettingSection>
  );
}
