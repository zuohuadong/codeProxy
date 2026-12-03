export type QuotaStatus = "idle" | "loading" | "success" | "error";

export type QuotaItem = {
  key?: string;
  label: string;
  percent: number | null;
  value?: string;
  resetAtMs?: number;
  windowSeconds?: number;
  meta?: string;
  /**
   * USD the proxy spent inside the window so far (backend `used_cost_usd`).
   * Undefined when the backend cannot tell, which is not the same as 0.
   */
  usedCostUsd?: number;
};

/** Remaining provider credit balance (Codex `credits` object). */
export type QuotaCredits = {
  /** Remaining credits. Compare hasBalance: 0 is a real, spent-out balance. */
  balance: number;
  hasBalance: boolean;
  hasCredits: boolean;
  unlimited: boolean;
};

/** One line of the provider's own usage menu ("Credits: 59,515 credits"). */
export type QuotaMenuRow = {
  label: string;
  value: string;
  hover?: string;
};

export type QuotaState = {
  status: QuotaStatus;
  items: QuotaItem[];
  planType?: string;
  resetCreditCount?: number;
  resetCreditExpirations?: string[];
  /** Credit balance, when the provider reports one. */
  credits?: QuotaCredits;
  /** The provider's own usage menu, so the card can reuse its wording. */
  menuRows?: QuotaMenuRow[];
  error?: string;
  errorCode?: string;
  errorDetail?: string;
  updatedAt?: number;
};
