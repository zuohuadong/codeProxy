import { parse as parseYaml } from "yaml";
import { effectiveConfigDocument, type LiveConfig } from "@features/visual-config-editor";

export type ConfigRiskSnapshot = {
  commercialMode: boolean;
  debug: boolean;
  loggingToFile: boolean;
  requestLog: boolean;
  storeContent: boolean;
  websocketAuth: boolean;
  allowRemote: boolean;
  autoUpdateChannel: string;
  autoUpdateDockerImage: string;
  contentRetentionDays: number;
  bodyStorageMaxTotalSizeMb: number;
  logsMaxTotalSizeMb: number;
  listener: string;
};

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** `live` 补上存在数据库里、config.yaml 里没有的设置，否则调试、请求体存储这些开关永远读成关。 */
export function readConfigRiskSnapshot(
  yamlContent: string,
  live: LiveConfig | null,
): ConfigRiskSnapshot {
  try {
    const parsed = effectiveConfigDocument(asRecord(parseYaml(yamlContent)) ?? {}, live);
    const requestLogStorage = asRecord(parsed["request-log-storage"]);
    const remoteManagement = asRecord(parsed["remote-management"]);
    const autoUpdate = asRecord(parsed["auto-update"]);
    const tls = asRecord(parsed.tls);
    return {
      commercialMode: Boolean(parsed["commercial-mode"]),
      debug: Boolean(parsed.debug),
      loggingToFile: Boolean(parsed["logging-to-file"]),
      requestLog: Boolean(parsed["request-log"]),
      storeContent: Boolean(requestLogStorage?.["store-content"]),
      websocketAuth: Boolean(parsed["ws-auth"]),
      allowRemote: Boolean(remoteManagement?.["allow-remote"]),
      autoUpdateChannel: String(autoUpdate?.channel ?? "main"),
      autoUpdateDockerImage: String(autoUpdate?.["docker-image"] ?? "ghcr.io/kittors/clirelay"),
      contentRetentionDays: Number(requestLogStorage?.["content-retention-days"] ?? 30),
      bodyStorageMaxTotalSizeMb: Number(requestLogStorage?.["max-total-size-mb"] ?? 1024),
      logsMaxTotalSizeMb: Number(parsed["logs-max-total-size-mb"] ?? 0),
      listener: JSON.stringify({
        host: parsed.host ?? "",
        port: parsed.port ?? "",
        tls: tls ?? {},
      }),
    };
  } catch {
    return {
      commercialMode: false,
      debug: false,
      loggingToFile: false,
      requestLog: false,
      storeContent: false,
      websocketAuth: false,
      allowRemote: false,
      autoUpdateChannel: "main",
      autoUpdateDockerImage: "ghcr.io/kittors/clirelay",
      contentRetentionDays: 30,
      bodyStorageMaxTotalSizeMb: 1024,
      logsMaxTotalSizeMb: 0,
      listener: "",
    };
  }
}

export function collectSaveWarningKeys(
  previous: ConfigRiskSnapshot,
  next: ConfigRiskSnapshot,
): string[] {
  const warnings: string[] = [];
  if (!previous.requestLog && next.requestLog) warnings.push("request_log");
  if (!previous.storeContent && next.storeContent) warnings.push("body_storage_enable");
  if (previous.storeContent && !next.storeContent) warnings.push("body_storage_disable");
  if (!previous.debug && next.debug) warnings.push("debug");
  if (!previous.loggingToFile && next.loggingToFile) warnings.push("file_logging");
  if (previous.websocketAuth && !next.websocketAuth) warnings.push("ws_auth_disable");
  if (!previous.allowRemote && next.allowRemote) warnings.push("remote_management");
  if (previous.commercialMode !== next.commercialMode) warnings.push("commercial_mode");
  if (previous.autoUpdateChannel !== "dev" && next.autoUpdateChannel === "dev") {
    warnings.push("dev_updates");
  }
  if (
    previous.autoUpdateDockerImage !== next.autoUpdateDockerImage &&
    next.autoUpdateDockerImage !== "ghcr.io/kittors/clirelay"
  ) {
    warnings.push("custom_image");
  }
  if (next.storeContent && next.contentRetentionDays <= 0) warnings.push("unlimited_retention");
  if (next.storeContent && next.bodyStorageMaxTotalSizeMb <= 0) {
    warnings.push("unbounded_body_size");
  }
  if (next.loggingToFile && next.logsMaxTotalSizeMb <= 0) {
    warnings.push("unbounded_file_logs");
  }
  if (previous.listener !== next.listener) warnings.push("listener");
  return warnings;
}
