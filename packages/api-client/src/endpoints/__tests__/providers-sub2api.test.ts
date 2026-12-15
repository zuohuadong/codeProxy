import { carryRawRecord } from "../provider-raw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { providersApi } from "../providers";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("../../client/client", () => ({
  apiClient: {
    get: mocks.get,
    put: mocks.put,
    patch: mocks.patch,
    delete: mocks.delete,
    post: vi.fn(),
  },
}));

describe("Sub2API ported providers (zhipu, deepseek, minimax, typesafe)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads and serializes Zhipu GLM multi-protocol keys with unmodeled fields preserved", async () => {
    mocks.get.mockResolvedValueOnce({
      "zhipu-api-key": [
        {
          id: "zp-1",
          "api-key": "zp-secret",
          name: "GLM Coding",
          "api-protocol": "anthropic",
          "custom-tag": "keep-me",
        },
        {
          "api-key": "oauth-row",
          account_type: "oauth",
        },
      ],
    });

    const list = await providersApi.getZhipuConfigs();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: "zp-1",
      apiKey: "zp-secret",
      name: "GLM Coding",
      baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
      apiProtocol: "anthropic",
    });

    await providersApi.saveZhipuConfigs([
      carryRawRecord({ ...list[0]!, apiProtocol: "responses" }, list[0]!),
    ]);
    expect(mocks.put).toHaveBeenCalledWith("/zhipu-api-key", [
      expect.objectContaining({
        id: "zp-1",
        "api-key": "zp-secret",
        "api-protocol": "responses",
        "custom-tag": "keep-me",
      }),
    ]);
  });

  it("supports DeepSeek, MiniMax, and TypeSafe CRUD endpoints and default base URLs", async () => {
    mocks.get
      .mockResolvedValueOnce({ "deepseek-api-key": [{ "api-key": "ds-1", "api-protocol": "adaptive" }] })
      .mockResolvedValueOnce({ "minimax-api-key": [{ "api-key": "mm-1", "api-protocol": "openai-responses" }] })
      .mockResolvedValueOnce({ "typesafe-api-key": [{ "api-key": "ts-1" }] });

    const ds = await providersApi.getDeepSeekConfigs();
    const mm = await providersApi.getMiniMaxConfigs();
    const ts = await providersApi.getTypeSafeConfigs();

    expect(ds[0]?.baseUrl).toBe("https://api.deepseek.com");
    expect(ds[0]?.apiProtocol).toBe("adaptive");
    expect(mm[0]?.baseUrl).toBe("https://api.minimax.io/v1");
    expect(mm[0]?.apiProtocol).toBe("responses");
    expect(ts[0]?.baseUrl).toBe("https://api.typesafe.ai");

    await providersApi.deleteTypeSafeConfig("ts-1");
    expect(mocks.delete).toHaveBeenCalledWith("/typesafe-api-key", undefined, {
      params: { "api-key": "ts-1" },
    });
  });
});
