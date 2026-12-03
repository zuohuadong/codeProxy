import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type {
  ProviderSimpleConfig,
  ResourceSharingInput,
  SharedProvidersView,
} from "@code-proxy/api-client";
import {
  DEFAULT_CACHE_TENANT_ID,
  setActiveCacheTenantId,
  setCacheTenantResolver,
} from "@code-proxy/domain";
import { ProvidersPage } from "@pages/providers/ProvidersPage";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";

/*
 * Platform sharing on the AI providers page: the platform administrator in the system tenant
 * shares an entry from its card; a granted tenant sees the shared entries apart, read-only, and
 * a save of its own list never carries one of them.
 */
const mocks = vi.hoisted(() => ({
  getGeminiKeys: vi.fn(async (): Promise<unknown[]> => []),
  getClaudeConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getCodexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOpenCodeGoConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getClineConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOllamaCloudConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getCommandCodeConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getVertexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getBedrockConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOpenAIProviders: vi.fn(async (): Promise<unknown[]> => []),
  getSharedProviders: vi.fn(async (): Promise<SharedProvidersView> => emptySharedView()),
  updateProviderSharing: vi.fn(async (_kind: string, _id: string, input: ResourceSharingInput) =>
    input.all
      ? { all: true, tenantIds: [] as string[] }
      : input.tenantIds.length > 0
        ? { all: false, tenantIds: input.tenantIds }
        : null,
  ),
  saveGeminiKeys: vi.fn(async (_configs: unknown[]) => ({})),
  getEntityStats: vi.fn(async () => ({ source: [] })),
  apiKeyEntriesList: vi.fn(async (): Promise<unknown[]> => []),
  channelGroupsList: vi.fn(async (): Promise<unknown[]> => []),
  proxiesList: vi.fn(async (): Promise<unknown[]> => []),
  tenants: vi.fn(async () => ({
    items: [
      {
        id: "sys",
        slug: "system",
        name: "System Administration",
        type: "system",
        status: "active",
        effective_status: "active",
      },
      {
        id: "t1",
        slug: "bamboo",
        name: "Bamboo",
        type: "standard",
        status: "active",
        effective_status: "active",
      },
    ],
  })),
}));

function emptySharedView(): SharedProvidersView {
  return {
    sharing: { supported: false, manageable: false },
    resources: [],
    shared: {
      gemini: [],
      claude: [],
      codex: [],
      "opencode-go": [],
      cline: [],
      "ollama-cloud": [],
      commandcode: [],
      vertex: [],
      bedrock: [],
      openai: [],
    },
  };
}

vi.mock("@app/providers/AuthProvider", () => ({
  useOptionalAuth: () => ({
    can: () => true,
    state: {
      principal: {
        platform_admin: true,
        effective_tenant: { id: "sys", type: "system", name: "System Administration" },
      },
    },
    actions: {},
  }),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    providersApi: {
      getGeminiKeys: mocks.getGeminiKeys,
      getClaudeConfigs: mocks.getClaudeConfigs,
      getCodexConfigs: mocks.getCodexConfigs,
      getOpenCodeGoConfigs: mocks.getOpenCodeGoConfigs,
      getClineConfigs: mocks.getClineConfigs,
      getOllamaCloudConfigs: mocks.getOllamaCloudConfigs,
      getCommandCodeConfigs: mocks.getCommandCodeConfigs,
      getVertexConfigs: mocks.getVertexConfigs,
      getBedrockConfigs: mocks.getBedrockConfigs,
      getOpenAIProviders: mocks.getOpenAIProviders,
      saveGeminiKeys: mocks.saveGeminiKeys,
    },
    providersSharingApi: {
      ...mod.providersSharingApi,
      getSharedProviders: mocks.getSharedProviders,
      updateProviderSharing: mocks.updateProviderSharing,
    },
    usageApi: {
      ...mod.usageApi,
      getEntityStats: mocks.getEntityStats,
    },
  };
});

vi.mock("@code-proxy/api-client/endpoints/api-keys", () => ({
  apiKeyEntriesApi: { list: mocks.apiKeyEntriesList },
}));

vi.mock("@code-proxy/api-client/endpoints/channel-groups", () => ({
  channelGroupsApi: { list: mocks.channelGroupsList },
}));

vi.mock("@code-proxy/api-client/endpoints/proxies", () => ({
  proxiesApi: { listSelectable: mocks.proxiesList },
}));

vi.mock("@code-proxy/api-client/endpoints/identity", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client/endpoints/identity")>();
  return { ...mod, identityApi: { ...mod.identityApi, tenants: mocks.tenants } };
});

const platformGemini: ProviderSimpleConfig = {
  id: "g-1",
  apiKey: "key-platform",
  name: "Platform Gemini",
  models: [],
} as unknown as ProviderSimpleConfig;

const ownGemini: ProviderSimpleConfig = {
  id: "own-1",
  apiKey: "key-own",
  name: "Mine",
  models: [],
} as unknown as ProviderSimpleConfig;

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/access/ai-providers"]}>
      <ThemeProvider>
        <ToastProvider>
          <Routes>
            <Route path="/access/ai-providers/*" element={<ProvidersPage />} />
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

/** The card a title belongs to: EntityCard renders a section per card. */
const cardOf = async (title: string) => {
  const heading = await screen.findByTitle(title);
  const card = heading.closest("section") ?? heading.closest("article");
  if (!card) throw new Error(`no card for ${title}`);
  return within(card as HTMLElement);
};

describe("ProvidersPage platform sharing", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    localStorage.clear();
    setCacheTenantResolver(null);
    setActiveCacheTenantId(DEFAULT_CACHE_TENANT_ID);
    vi.clearAllMocks();
    mocks.getSharedProviders.mockImplementation(async () => emptySharedView());
    mocks.saveGeminiKeys.mockImplementation(async () => ({}));
    mocks.getEntityStats.mockImplementation(async () => ({ source: [] }));
    mocks.apiKeyEntriesList.mockImplementation(async () => []);
    mocks.channelGroupsList.mockImplementation(async () => []);
    mocks.proxiesList.mockImplementation(async () => []);
  });

  afterEach(() => {
    cleanup();
  });

  test("the platform administrator shares an entry from its card", async () => {
    mocks.getGeminiKeys.mockImplementation(async () => [platformGemini]);
    mocks.getSharedProviders.mockImplementation(async () => ({
      ...emptySharedView(),
      sharing: { supported: true, manageable: true },
      resources: [
        {
          resourceId: "gemini:g-1",
          kind: "gemini",
          id: "g-1",
          name: "Platform Gemini",
          sharing: { all: true, tenantIds: [] },
        },
      ],
    }));
    const user = userEvent.setup();
    renderPage();

    const card = await cardOf("Platform Gemini");
    expect(card.getByTestId("resource-sharing-badge")).toHaveTextContent("Shared with all tenants");
    await waitFor(() => expect(mocks.tenants).toHaveBeenCalled());

    await user.click(card.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Share with tenants…" }));
    const dialog = await screen.findByRole("dialog", { name: /share provider "platform gemini"/i });
    expect(
      within(dialog).getByText(/one key; rotating, disabling or deleting/i),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("radio", { name: /share with specific tenants/i }));
    await user.click(within(dialog).getByRole("combobox", { name: /tenants/i }));
    await user.click(await screen.findByRole("option", { name: /^bamboo$/i }));
    await user.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.updateProviderSharing).toHaveBeenCalledWith("gemini", "g-1", {
        all: false,
        tenantIds: ["t1"],
      }),
    );
    expect(await screen.findByText('Sharing updated for "Platform Gemini"')).toBeInTheDocument();
  });

  test("a granted tenant sees shared entries apart, read-only, and never saves them", async () => {
    mocks.getGeminiKeys.mockImplementation(async () => [ownGemini]);
    mocks.getSharedProviders.mockImplementation(async () => ({
      ...emptySharedView(),
      sharing: { supported: true, manageable: false },
      shared: {
        ...emptySharedView().shared,
        gemini: [
          {
            id: "g-1",
            kind: "gemini",
            name: "Platform Gemini",
            label: "Platform Gemini",
            apiKey: "****",
            baseUrl: "https://gemini.example/***",
            models: [{ name: "gemini-2.5-pro" }],
            excludedModels: [],
            disabled: false,
            apiKeyEntryCount: 0,
          },
        ],
      },
    }));
    const user = userEvent.setup();
    renderPage();

    const section = await screen.findByTestId("shared-providers-section");
    expect(within(section).getByText("Shared by platform")).toBeInTheDocument();
    const sharedCard = (await within(section).findByTitle("Platform Gemini")).closest("section");
    if (!sharedCard) throw new Error("no shared card");
    expect(within(sharedCard).getByTestId("shared-provider-badge")).toHaveTextContent(
      "Platform shared",
    );
    expect(within(sharedCard).getByText("****")).toBeInTheDocument();
    expect(within(sharedCard).getByText("https://gemini.example/***")).toBeInTheDocument();
    expect(within(sharedCard).getByText("gemini-2.5-pro")).toBeInTheDocument();
    // Read-only: no menu, no power toggle, no selection.
    expect(
      within(sharedCard).queryByRole("button", { name: "More actions" }),
    ).not.toBeInTheDocument();
    expect(within(sharedCard).queryByRole("button", { name: "Disable" })).not.toBeInTheDocument();
    expect(within(sharedCard).queryByRole("checkbox")).not.toBeInTheDocument();
    // Nothing to manage: no share entry either, and the tenant directory is never fetched.
    expect(screen.queryByRole("menuitem", { name: "Share with tenants…" })).not.toBeInTheDocument();
    expect(mocks.tenants).not.toHaveBeenCalled();

    // The tenant's own card is a normal, editable card.
    const own = await cardOf("Mine");
    expect(own.queryByTestId("shared-provider-badge")).not.toBeInTheDocument();
    expect(own.getByRole("button", { name: "More actions" })).toBeInTheDocument();

    // A save of its own list carries only its own entry.
    await user.click(own.getByRole("button", { name: "Disable" }));
    await waitFor(() => expect(mocks.saveGeminiKeys).toHaveBeenCalled());
    const saved = mocks.saveGeminiKeys.mock.calls[0]?.[0] as ProviderSimpleConfig[];
    expect(saved.map((item) => item.name)).toEqual(["Mine"]);
  });

  test("an old backend without the sharing view hides every sharing control", async () => {
    mocks.getGeminiKeys.mockImplementation(async () => [platformGemini]);
    const user = userEvent.setup();
    renderPage();

    const card = await cardOf("Platform Gemini");
    expect(card.queryByTestId("resource-sharing-badge")).not.toBeInTheDocument();
    await user.click(card.getByRole("button", { name: "More actions" }));
    expect(await screen.findByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Share with tenants…" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("shared-providers-section")).not.toBeInTheDocument();
  });
});
