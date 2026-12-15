import type {
  PayloadFilterRule,
  PayloadModelEntry,
  PayloadReplaceRule,
  PayloadRule,
  VisualConfigValues,
} from "./types";

type SerializedRule = Record<string, unknown> & { models: Array<Record<string, unknown>> };

function serializeModels(models: PayloadModelEntry[] | undefined): Array<Record<string, unknown>> {
  return (models || [])
    .filter((m) => m.name?.trim())
    .map((m) => {
      const obj: Record<string, unknown> = { name: m.name.trim() };
      if (m.protocol) obj.protocol = m.protocol;
      return obj;
    });
}

function serializeValueRule(rule: PayloadRule): SerializedRule {
  const params: Record<string, unknown> = {};
  for (const param of rule.params || []) {
    if (!param.path?.trim()) continue;
    let value: unknown = param.value;
    if (param.valueType === "number") {
      const num = Number(param.value);
      value = Number.isFinite(num) ? num : param.value;
    } else if (param.valueType === "boolean") {
      value = param.value === "true";
    } else if (param.valueType === "json") {
      try {
        value = JSON.parse(param.value);
      } catch {
        value = param.value;
      }
    }
    params[param.path.trim()] = value;
  }
  return { models: serializeModels(rule.models), params };
}

function serializeFilterRule(rule: PayloadFilterRule): SerializedRule {
  const params = (Array.isArray(rule.params) ? rule.params : [])
    .map((path) => String(path).trim())
    .filter(Boolean);
  return { models: serializeModels(rule.models), params };
}

function serializeReplaceRule(rule: PayloadReplaceRule): SerializedRule {
  const target: Record<string, unknown> = {};
  if (rule.targetMode === "paths") {
    const paths = (rule.pathsText || "")
      .split(/[,\n]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    target.paths = paths;
  } else {
    target.role = rule.role || "user";
    if (rule.all) {
      target.all = true;
    } else {
      const positions = (rule.positionsText || "")
        .split(/[,\s]+/)
        .map((v) => Number.parseInt(v.trim(), 10))
        .filter((n) => Number.isInteger(n) && n > 0);
      target.positions = positions.length > 0 ? positions : [1];
    }
  }

  const replacements: Array<Record<string, string>> = [];
  for (const item of rule.replacements || []) {
    if (!item.source) continue;
    if (item.mode === "regex") {
      replacements.push({ pattern: item.source, replacement: item.replacement ?? "" });
    } else {
      replacements.push({ [item.source]: item.replacement ?? "" });
    }
  }

  return {
    models: serializeModels(rule.models),
    target,
    replacements,
  };
}

function serializeKept<T>(
  rules: T[],
  serialize: (rule: T) => SerializedRule,
  extraKeep?: (serialized: SerializedRule) => boolean,
): { rules: SerializedRule[]; indexes: number[] } {
  const kept: SerializedRule[] = [];
  const indexes: number[] = [];
  (rules || []).forEach((rule, index) => {
    const serialized = serialize(rule);
    if (serialized.models.length === 0) return;
    if (extraKeep && !extraKeep(serialized)) return;
    kept.push(serialized);
    indexes.push(index);
  });
  return { rules: kept, indexes };
}

export function serializePayloadRulesForYaml(rules: PayloadRule[]): Array<Record<string, unknown>> {
  return serializeKept(rules, serializeValueRule).rules;
}

export function serializePayloadFilterRulesForYaml(
  rules: PayloadFilterRule[],
): Array<Record<string, unknown>> {
  return serializeKept(rules, serializeFilterRule).rules;
}

export function serializePayloadReplaceRulesForYaml(
  rules: PayloadReplaceRule[],
): Array<Record<string, unknown>> {
  return serializeKept(
    rules,
    serializeReplaceRule,
    (serialized) =>
      Array.isArray(serialized.replacements) && serialized.replacements.length > 0,
  ).rules;
}

/** 页面上编辑的四类规则，试运行时作为草稿发给后端。 */
export type PayloadDraftSection = "default" | "override" | "filter" | "replace";

export function payloadRulesDraft(
  values: Pick<
    VisualConfigValues,
    "payloadDefaultRules" | "payloadOverrideRules" | "payloadFilterRules"
  > & {
    payloadReplaceRules?: PayloadReplaceRule[];
  },
): {
  rules: Record<PayloadDraftSection, Array<Record<string, unknown>>>;
  formIndexes: Record<PayloadDraftSection, number[]>;
} {
  const defaults = serializeKept(values.payloadDefaultRules, serializeValueRule);
  const overrides = serializeKept(values.payloadOverrideRules, serializeValueRule);
  const filters = serializeKept(values.payloadFilterRules, serializeFilterRule);
  const replaces = serializeKept(
    values.payloadReplaceRules ?? [],
    serializeReplaceRule,
    (serialized) =>
      Array.isArray(serialized.replacements) && serialized.replacements.length > 0,
  );
  return {
    rules: {
      default: defaults.rules,
      override: overrides.rules,
      filter: filters.rules,
      replace: replaces.rules,
    },
    formIndexes: {
      default: defaults.indexes,
      override: overrides.indexes,
      filter: filters.indexes,
      replace: replaces.indexes,
    },
  };
}
