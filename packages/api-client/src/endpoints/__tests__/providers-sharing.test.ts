import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();
const putMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: { get: getMock, put: putMock, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe("provider sharing", () => {
  beforeEach(() => {
    getMock.mockReset();
    putMock.mockReset();
  });

  test("treats a backend without the sharing view as unsupported", async () => {
    const { providersSharingApi } = await import("@code-proxy/api-client/endpoints/provider-sharing");
    getMock.mockResolvedValue({ shared: { gemini: [{ id: "g-1", name: "stray" }] } });

    const view = await providersSharingApi.getSharedProviders();

    expect(view.sharing).toEqual({ supported: false, manageable: false });
    expect(view.resources).toEqual([]);
    expect(view.shared.gemini).toEqual([]);
  });

  test("reads the platform's resources with their grants", async () => {
    const { providersSharingApi } = await import("@code-proxy/api-client/endpoints/provider-sharing");
    getMock.mockResolvedValue({
      sharing: { supported: true, manageable: true },
      resources: [
        {
          resource_id: "gemini:g-1",
          kind: "gemini",
          id: "g-1",
          name: "Platform",
          sharing: { all: true, tenant_ids: [] },
        },
        { kind: "openai", id: "o-1", name: "Compat", sharing: { tenant_ids: ["t1"] } },
        { kind: "gemini", id: "", name: "no id" },
        { kind: "ampcode", id: "a-1", name: "not shareable" },
      ],
    });

    const view = await providersSharingApi.getSharedProviders();

    expect(view.sharing).toEqual({ supported: true, manageable: true });
    expect(view.resources).toEqual([
      {
        resourceId: "gemini:g-1",
        kind: "gemini",
        id: "g-1",
        name: "Platform",
        sharing: { all: true, tenantIds: [] },
      },
      {
        resourceId: "openai:o-1",
        kind: "openai",
        id: "o-1",
        name: "Compat",
        sharing: { all: false, tenantIds: ["t1"] },
      },
    ]);
    expect(view.shared.openai).toEqual([]);
  });

  test("reads a grantee's shared entries with only the display fields", async () => {
    const { providersSharingApi } = await import("@code-proxy/api-client/endpoints/provider-sharing");
    getMock.mockResolvedValue({
      sharing: { supported: true, manageable: false },
      shared: {
        gemini: [
          {
            id: "g-1",
            name: "Platform Gemini",
            "api-key": "****",
            "base-url": "https://gemini.example/***",
            models: [{ name: "gemini-2.5-pro" }],
          },
          { id: "", name: "dropped" },
        ],
        vertex: [{ id: "v-1", prefix: "team", "api-key": "****" }],
        bedrock: [{ id: "b-1", "access-key-id": "****", "secret-access-key": "****" }],
        openai: [
          {
            id: "o-1",
            name: "Compat",
            "api-key-entries": [{ "api-key": "****" }, { "api-key": "****" }],
            headers: { Authorization: "Bearer x" },
          },
        ],
      },
    });

    const view = await providersSharingApi.getSharedProviders();

    expect(view.resources).toEqual([]);
    expect(view.shared.gemini).toEqual([
      {
        id: "g-1",
        kind: "gemini",
        name: "Platform Gemini",
        label: "Platform Gemini",
        apiKey: "****",
        baseUrl: "https://gemini.example/***",
        prefix: undefined,
        proxyUrl: undefined,
        models: [{ name: "gemini-2.5-pro" }],
        excludedModels: [],
        disabled: false,
        apiKeyEntryCount: 0,
      },
    ]);
    // No name: the prefix labels it.
    expect(view.shared.vertex[0]?.label).toBe("team");
    expect(view.shared.vertex[0]?.prefix).toBe("team");
    // Bedrock SIGv4 shows the masked access key id as its credential row.
    expect(view.shared.bedrock[0]?.apiKey).toBe("****");
    // OpenAI compatibility counts its key entries; the raw headers never reach the page.
    expect(view.shared.openai[0]?.apiKeyEntryCount).toBe(2);
    expect(JSON.stringify(view.shared.openai)).not.toContain("Bearer");
  });

  test("updates sharing by kind and entry id and returns the normalized grant", async () => {
    const { providersSharingApi } = await import("@code-proxy/api-client/endpoints/provider-sharing");
    putMock.mockResolvedValue({ status: "ok", sharing: { all: false, tenant_ids: ["t1"] } });

    const result = await providersSharingApi.updateProviderSharing("opencode-go", "key/1", {
      all: false,
      tenantIds: ["t1", "t1"],
    });

    expect(putMock).toHaveBeenCalledWith("/providers/opencode-go/key%2F1/sharing", {
      all: false,
      tenant_ids: ["t1"],
    });
    expect(result).toEqual({ all: false, tenantIds: ["t1"] });

    putMock.mockResolvedValue({ status: "ok", sharing: null });
    expect(
      await providersSharingApi.updateProviderSharing("gemini", "g-1", { all: false, tenantIds: [] }),
    ).toBeNull();
  });
});
