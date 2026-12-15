import { describe, expect, test } from "vitest";
import {
  payloadRulesDraft,
  serializePayloadReplaceRulesForYaml,
  serializePayloadRulesForYaml,
} from "./payloadSerialization";
import type { PayloadFilterRule, PayloadRule } from "./types";

const rule = (id: string, names: string[], params: PayloadRule["params"]): PayloadRule => ({
  id,
  models: names.map((name, i) => ({ id: `${id}-${i}`, name })),
  params,
});

describe("payloadRulesDraft", () => {
  test("drafts the rules the way saving writes them and keeps each one's place on the page", () => {
    const draft = payloadRulesDraft({
      payloadDefaultRules: [
        rule("a", ["  "], [{ id: "1", path: "x", valueType: "string", value: "y" }]),
        rule(
          "b",
          [" gpt-* "],
          [
            { id: "2", path: " max_tokens ", valueType: "number", value: "4096" },
            { id: "3", path: "stream", valueType: "boolean", value: "true" },
            { id: "4", path: "metadata", valueType: "json", value: '{"tier":"gold"}' },
            { id: "5", path: "broken", valueType: "json", value: "{oops" },
            { id: "6", path: " ", valueType: "string", value: "ignored" },
          ],
        ),
      ],
      payloadOverrideRules: [],
      payloadFilterRules: [
        { id: "f", models: [{ id: "f-0", name: "*", protocol: "codex" }], params: [" top_p ", ""] },
      ] satisfies PayloadFilterRule[],
    });

    expect(draft.rules).toEqual({
      default: [
        {
          models: [{ name: "gpt-*" }],
          params: { max_tokens: 4096, stream: true, metadata: { tier: "gold" }, broken: "{oops" },
        },
      ],
      override: [],
      filter: [{ models: [{ name: "*", protocol: "codex" }], params: ["top_p"] }],
      replace: [],
    });
    // The rule without a model is not drafted, so the drafted rule is the page's second.
    expect(draft.formIndexes).toEqual({ default: [1], override: [], filter: [0], replace: [] });
    expect(draft.rules.default).toEqual(
      serializePayloadRulesForYaml([
        rule("a", ["  "], []),
        rule(
          "b",
          [" gpt-* "],
          [
            { id: "2", path: " max_tokens ", valueType: "number", value: "4096" },
            { id: "3", path: "stream", valueType: "boolean", value: "true" },
            { id: "4", path: "metadata", valueType: "json", value: '{"tier":"gold"}' },
            { id: "5", path: "broken", valueType: "json", value: "{oops" },
          ],
        ),
      ]),
    );
  });

  test("serializes replace rules for role/positions, role/all, and explicit JSON paths", () => {
    const replaceRules = [
      {
        id: "r1",
        models: [{ id: "m1", name: "claude-*", protocol: "claude" as const }],
        targetMode: "role" as const,
        role: "system" as const,
        positionsText: "1, 2",
        all: false,
        pathsText: "",
        replacements: [
          { id: "p1", mode: "literal" as const, source: "foo", replacement: "bar" },
          { id: "p2", mode: "regex" as const, source: "secret_\\d+", replacement: "[REDACTED]" },
        ],
      },
      {
        id: "r2",
        models: [{ id: "m2", name: "gpt-5*" }],
        targetMode: "paths" as const,
        role: "user" as const,
        positionsText: "1",
        all: true,
        pathsText: "instructions, input.0.content",
        replacements: [{ id: "p3", mode: "literal" as const, source: "old", replacement: "new" }],
      },
    ];
    const serialized = serializePayloadReplaceRulesForYaml(replaceRules);
    expect(serialized).toEqual([
      {
        models: [{ name: "claude-*", protocol: "claude" }],
        target: { role: "system", positions: [1, 2] },
        replacements: [
          { foo: "bar" },
          { pattern: "secret_\\d+", replacement: "[REDACTED]" },
        ],
      },
      {
        models: [{ name: "gpt-5*" }],
        target: { paths: ["instructions", "input.0.content"] },
        replacements: [{ old: "new" }],
      },
    ]);
  });
});
