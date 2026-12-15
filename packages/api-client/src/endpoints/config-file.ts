import { apiClient } from "../client/client";

export interface ConfigYamlSnapshot {
  content: string;
  etag: string | null;
  serverId: string | null;
}

export const configFileApi = {
  fetchConfigYaml: () =>
    apiClient.getText("/config.yaml", {
      headers: { Accept: "application/yaml, text/yaml, text/plain" },
      timeoutMs: 60000,
    }),
  fetchConfigYamlWithMeta: async (): Promise<ConfigYamlSnapshot> => {
    const res = await apiClient.getTextWithMeta("/config.yaml", {
      headers: { Accept: "application/yaml, text/yaml, text/plain" },
      timeoutMs: 60000,
    });
    return { content: res.text, etag: res.etag, serverId: res.serverId };
  },
  saveConfigYaml: (content: string, options?: { ifMatch?: string | null }) => {
    const ifMatch = typeof options?.ifMatch === "string" ? options.ifMatch.trim() : "";
    return apiClient.putRawText("/config.yaml", content, {
      headers: {
        "Content-Type": "application/yaml",
        Accept: "application/json, text/plain, */*",
        ...(ifMatch ? { "If-Match": ifMatch } : {}),
      },
      timeoutMs: 60000,
    });
  },
  getServerId: () =>
    apiClient.get<{ "server-id"?: string; server_id?: string }>("/server-id"),
};
