import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getModelConfigRows: vi.fn(),
  patchFields: vi.fn(),
}));

vi.mock("@code-proxy/api-client", () => ({
  authFilesApi: { patchFields: mocks.patchFields },
  modelsApi: { getModelConfigRows: mocks.getModelConfigRows },
}));

const { useModelConfigToggles } = await import("../hooks/useModelConfigToggles");

const row = (id: string, enabled: boolean) => ({
  id,
  owned_by: "devin",
  description: "",
  enabled,
});

const detailFile = (excluded_models: string[] = []) => ({
  name: "devin-user.json",
  excluded_models,
});

describe("useModelConfigToggles", () => {
  beforeEach(() => {
    mocks.getModelConfigRows.mockReset();
    mocks.patchFields.mockReset();
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2-1", true), row("gpt-6-sol", true)]);
  });

  test("only this account's exclusions turn a model off", async () => {
    const { result } = renderHook(() =>
      useModelConfigToggles(detailFile(["GPT-6-SOL"])),
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.isEnabled("swe-2-1")).toBe(true);
    // Ids are matched case-insensitively.
    expect(result.current.isEnabled("gpt-6-sol")).toBe(false);
    expect(result.current.isExcluded("gpt-6-sol")).toBe(true);
  });

  test("turning off adds the model to the account's excluded_models", async () => {
    let finish: (() => void) | null = null;
    mocks.patchFields.mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const { result } = renderHook(() => useModelConfigToggles(detailFile()));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.toggle("swe-2-1"));
    // Optimistic: the switch moves before the write resolves.
    expect(result.current.isEnabled("swe-2-1")).toBe(false);
    expect(result.current.pendingId).toBe("swe-2-1");

    expect(mocks.patchFields).toHaveBeenCalledWith({
      name: "devin-user.json",
      excluded_models: ["swe-2-1"],
    });

    await act(async () => {
      finish?.();
    });
    expect(result.current.pendingId).toBeNull();
  });

  test("turning on removes the matching exclusion", async () => {
    mocks.patchFields.mockResolvedValue({});
    const { result } = renderHook(() =>
      useModelConfigToggles(detailFile(["swe-2-1", "gpt-6-sol"])),
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      result.current.toggle("swe-2-1");
    });

    expect(result.current.isEnabled("swe-2-1")).toBe(true);
    expect(mocks.patchFields).toHaveBeenCalledWith({
      name: "devin-user.json",
      excluded_models: ["gpt-6-sol"],
    });
  });

  test("puts the switch back and reports the failure", async () => {
    mocks.patchFields.mockRejectedValue(new Error("database is read-only"));
    const { result } = renderHook(() => useModelConfigToggles(detailFile()));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      result.current.toggle("swe-2-1");
    });

    expect(result.current.isEnabled("swe-2-1")).toBe(true);
    expect(result.current.error).toBe("database is read-only");
  });

  test("models disabled in the tenant library stay locked off", async () => {
    mocks.getModelConfigRows.mockResolvedValue([row("swe-2-1", false), row("gpt-6-sol", true)]);
    const { result } = renderHook(() => useModelConfigToggles(detailFile()));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.isEnabled("swe-2-1")).toBe(false);
    expect(result.current.isLibraryDisabled("swe-2-1")).toBe(true);
    expect(result.current.isEnabled("gpt-6-sol")).toBe(true);
  });
});
