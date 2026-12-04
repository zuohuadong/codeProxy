import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getModelConfigRows: vi.fn(),
  setModelConfigEnabled: vi.fn(),
}));

vi.mock("@code-proxy/api-client", () => ({
  modelsApi: {
    getModelConfigRows: mocks.getModelConfigRows,
    setModelConfigEnabled: mocks.setModelConfigEnabled,
  },
}));

const { useModelConfigToggles } = await import("../hooks/useModelConfigToggles");

const row = (id: string, enabled: boolean) => ({
  id,
  owned_by: "devin",
  description: "",
  enabled,
  // The write sends the row back whole; the price must survive the round trip.
  pricing: { mode: "per_token", input_price_per_million: 3, output_price_per_million: 15 },
});

describe("useModelConfigToggles", () => {
  beforeEach(() => {
    mocks.getModelConfigRows.mockReset();
    mocks.setModelConfigEnabled.mockReset();
  });

  test("exposes the tenant library state per model", async () => {
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2", true), row("GPT-6-SOL", false)]);

    const { result } = renderHook(() => useModelConfigToggles("devin-user.json"));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.enabledById.get("swe-2")).toBe(true);
    // Ids are matched case-insensitively: the provider catalog and the library
    // do not agree on case.
    expect(result.current.enabledById.get("gpt-6-sol")).toBe(false);
  });

  test("flips optimistically and sends the untouched row back", async () => {
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2", true)]);
    let finish: (() => void) | null = null;
    mocks.setModelConfigEnabled.mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    const { result } = renderHook(() => useModelConfigToggles("devin-user.json"));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.toggle("swe-2"));
    // Optimistic: the switch moves before the write resolves.
    expect(result.current.enabledById.get("swe-2")).toBe(false);
    expect(result.current.pendingId).toBe("swe-2");

    const [sentRow, sentEnabled, sentScope] = mocks.setModelConfigEnabled.mock.calls[0];
    expect(sentEnabled).toBe(false);
    expect(sentScope).toBe("active");
    expect(sentRow.pricing).toEqual(row("swe-2", true).pricing);
    expect(sentRow.owned_by).toBe("devin");

    await act(async () => {
      finish?.();
    });
    expect(result.current.pendingId).toBeNull();
  });

  test("puts the switch back and reports the failure", async () => {
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2", true)]);
    mocks.setModelConfigEnabled.mockRejectedValue(new Error("database is read-only"));

    const { result } = renderHook(() => useModelConfigToggles("devin-user.json"));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      result.current.toggle("swe-2");
    });

    expect(result.current.enabledById.get("swe-2")).toBe(true);
    expect(result.current.error).toBe("database is read-only");
  });

  test("models without a library row get no switch", async () => {
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2", true)]);

    const { result } = renderHook(() => useModelConfigToggles("devin-user.json"));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.enabledById.has("swe-2")).toBe(true);
    expect(result.current.enabledById.has("gpt-6-sol")).toBe(false);
  });
});