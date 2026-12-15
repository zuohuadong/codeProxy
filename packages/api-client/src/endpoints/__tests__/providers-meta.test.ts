import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();
const getTextWithMetaMock = vi.fn();
const putRawTextMock = vi.fn();
const putMock = vi.fn();
const patchMock = vi.fn();
const deleteMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: {
    get: getMock,
    getTextWithMeta: getTextWithMetaMock,
    putRawText: putRawTextMock,
    put: putMock,
    patch: patchMock,
    delete: deleteMock,
  },
}));

describe("providersApi Meta Muse & configFileApi ETag", () => {
  beforeEach(() => {
    getMock.mockReset();
    getTextWithMetaMock.mockReset();
    putRawTextMock.mockReset();
    putMock.mockReset();
    patchMock.mockReset();
    deleteMock.mockReset();
  });

  test("normalizes Meta Muse configs with default Base URL and skips OAuth/runtime rows", async () => {
    const { providersApi } = await import("@code-proxy/api-client/endpoints/providers");
    getMock.mockResolvedValue({
      "meta-api-key": [
        { name: "Meta Default", "api-key": "meta-sk-1" },
        {
          name: "Meta Custom",
          "api-key": "meta-sk-2",
          disabled: true,
          "base-url": " https://api.meta.ai/v1/ ",
          "proxy-id": "jp-1",
          models: [{ name: "llama-4-maverick", alias: "maverick" }],
          "excluded-models": ["llama-4-scout"],
        },
        { name: "OAuth Meta", "api-key": "tok", account_type: "oauth" },
        { name: "Runtime Meta", "api-key": "tok2", runtime_only: true },
      ],
    });

    const result = await providersApi.getMetaConfigs();
    expect(getMock).toHaveBeenCalledWith("/meta-api-key");
    expect(result).toEqual([
      {
        name: "Meta Default",
        apiKey: "meta-sk-1",
        baseUrl: "https://api.meta.ai/v1",
      },
      {
        name: "Meta Custom",
        apiKey: "meta-sk-2",
        disabled: true,
        baseUrl: "https://api.meta.ai/v1",
        proxyId: "jp-1",
        models: [{ name: "llama-4-maverick", alias: "maverick" }],
        excludedModels: ["llama-4-scout"],
      },
    ]);
  });

  test("serializes and deletes Meta Muse configs", async () => {
    const { providersApi } = await import("@code-proxy/api-client/endpoints/providers");
    putMock.mockResolvedValue({ status: "ok" });
    deleteMock.mockResolvedValue({ status: "ok" });

    await providersApi.saveMetaConfigs([
      {
        name: "Meta Team",
        apiKey: "meta-sk-1",
        prefix: "meta",
        baseUrl: "https://api.meta.ai/v1",
        proxyId: "jp-1",
        models: [{ name: "llama-4-maverick" }],
      },
    ]);

    expect(putMock).toHaveBeenCalledWith("/meta-api-key", [
      {
        name: "Meta Team",
        "api-key": "meta-sk-1",
        prefix: "meta",
        "base-url": "https://api.meta.ai/v1",
        "proxy-id": "jp-1",
        models: [{ name: "llama-4-maverick" }],
      },
    ]);

    await providersApi.deleteMetaConfig("meta-sk-1");
    expect(deleteMock).toHaveBeenCalledWith("/meta-api-key", undefined, {
      params: { "api-key": "meta-sk-1" },
    });
  });

  test("fetches config.yaml with ETag/server-id metadata and sends If-Match on save", async () => {
    const { configFileApi } = await import("../config-file");
    getTextWithMetaMock.mockResolvedValue({
      text: "port: 8317\n",
      etag: '"sha256-abc"',
      serverId: "srv-123",
    });
    putRawTextMock.mockResolvedValue({ ok: true });
    getMock.mockResolvedValue({ "server-id": "srv-123" });

    const snap = await configFileApi.fetchConfigYamlWithMeta();
    expect(snap).toEqual({
      content: "port: 8317\n",
      etag: '"sha256-abc"',
      serverId: "srv-123",
    });

    await configFileApi.saveConfigYaml("port: 8318\n", { ifMatch: '"sha256-abc"' });
    expect(putRawTextMock).toHaveBeenCalledWith(
      "/config.yaml",
      "port: 8318\n",
      expect.objectContaining({
        headers: expect.objectContaining({
          "Content-Type": "application/yaml",
          "If-Match": '"sha256-abc"',
        }),
      }),
    );

    await expect(configFileApi.getServerId()).resolves.toEqual({ "server-id": "srv-123" });
  });
});
