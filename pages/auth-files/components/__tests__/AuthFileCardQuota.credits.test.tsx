import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { AuthFileCardQuota } from "../AuthFileCardQuota";

const renderQuotaBar = () => null;

const baseProps = {
  provider: "codex" as const,
  probing: false,
  dense: false,
  renderQuotaBar,
  emptyLabel: "no quota",
};

describe("AuthFileCardQuota credits", () => {
  test("shows the provider credit balance under the quota bars", () => {
    render(
      <AuthFileCardQuota
        {...baseProps}
        slots={[
          {
            id: "code_week",
            label: "Weekly",
            item: { key: "code_week", label: "Weekly", percent: 100, windowSeconds: 604800 },
          },
        ]}
        credits={{ balance: 59514.92, hasBalance: true, hasCredits: true, unlimited: false }}
        menuRows={[
          { label: "Credits", value: "59,515 credits", hover: "Credits let you keep working" },
        ]}
      />,
    );
    const line = screen.getByTestId("auth-file-card-credits");
    expect(line).toHaveTextContent("59,515");
    expect(line.getAttribute("title")).toBe("Credits let you keep working");
  });

  test("says unlimited instead of printing a balance", () => {
    render(
      <AuthFileCardQuota
        {...baseProps}
        slots={[]}
        credits={{ balance: 0, hasBalance: false, hasCredits: true, unlimited: true }}
      />,
    );
    expect(screen.getByTestId("auth-file-card-credits").textContent ?? "").not.toMatch(/\d/);
  });

  // A weekly-only Codex plan used to render one bar and look like three failed
  // to load; the card now says which window the account actually reports.
  test("explains a weekly-only codex account", () => {
    render(
      <AuthFileCardQuota
        {...baseProps}
        slots={[
          {
            id: "code_week",
            label: "Weekly",
            item: { key: "code_week", label: "Weekly", percent: 100, windowSeconds: 604800 },
          },
        ]}
      />,
    );
    expect(screen.getByTestId("auth-file-card-credits-weekly-only")).toBeInTheDocument();
  });

  test("does not print the note when a 5-hour window exists", () => {
    render(
      <AuthFileCardQuota
        {...baseProps}
        slots={[
          {
            id: "code_5h",
            label: "5h",
            item: { key: "code_5h", label: "5h", percent: 99, windowSeconds: 18000 },
          },
        ]}
      />,
    );
    expect(screen.queryByTestId("auth-file-card-credits-weekly-only")).toBeNull();
  });
});
