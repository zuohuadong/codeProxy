import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { withRawRecord } from "@code-proxy/api-client";
import { ToastProvider } from "@code-proxy/ui";
import { Sub2ApiChannelPanel } from "../components/Sub2ApiChannelPanel";

const mocks = vi.hoisted(() => ({
  getZhipuConfigs: vi.fn(),
  saveZhipuConfigs: vi.fn(),
  getTypeSafeConfigs: vi.fn(),
  saveTypeSafeConfigs: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    providersApi: {
      ...actual.providersApi,
      getZhipuConfigs: mocks.getZhipuConfigs,
      saveZhipuConfigs: mocks.saveZhipuConfigs,
      getTypeSafeConfigs: mocks.getTypeSafeConfigs,
      saveTypeSafeConfigs: mocks.saveTypeSafeConfigs,
    },
  };
});

describe("Sub2ApiChannelPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("edits Zhipu GLM multi-protocol mode and saves configs preserving raw record", async () => {
    const user = userEvent.setup();
    const initialRow = withRawRecord(
      { id: "zp-1", "api-key": "zp-key-1", "api-protocol": "adaptive", "extra-flag": true },
      { id: "zp-1", apiKey: "zp-key-1", name: "Primary GLM", apiProtocol: "adaptive" as const },
    );
    mocks.getZhipuConfigs.mockResolvedValue([initialRow]);
    mocks.saveZhipuConfigs.mockResolvedValue({});

    render(
      <ToastProvider>
        <Sub2ApiChannelPanel channel="zhipu" canWrite={true} />
      </ToastProvider>,
    );

    expect(await screen.findByDisplayValue("Primary GLM")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Anthropic" }));
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(mocks.saveZhipuConfigs).toHaveBeenCalledTimes(1));
    expect(mocks.saveZhipuConfigs.mock.calls[0]?.[0]?.[0]).toMatchObject({
      id: "zp-1",
      apiKey: "zp-key-1",
      apiProtocol: "anthropic",
    });
  });

  test("renders TypeSafe /v1/systemone endpoint hint without protocol switcher", async () => {
    mocks.getTypeSafeConfigs.mockResolvedValue([]);

    render(
      <ToastProvider>
        <Sub2ApiChannelPanel channel="typesafe" canWrite={true} />
      </ToastProvider>,
    );

    expect(await screen.findByText(/Public endpoint: POST \/v1\/systemone/i)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Anthropic" })).not.toBeInTheDocument();
  });
});
