import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "@code-proxy/ui/icons";
import {
  makeClientId,
  VISUAL_CONFIG_PROTOCOL_OPTIONS,
  type PayloadModelEntry,
  type PayloadProtocol,
  type PayloadReplacementEntry,
  type PayloadReplaceRole,
  type PayloadReplaceRule,
  type PayloadReplaceTargetMode,
} from "@features/visual-config-editor";
import { Button, Select, surface, TextInput, ToggleSwitch } from "@code-proxy/ui";

export function PayloadReplaceRulesEditor({
  rules,
  disabled,
  onChange,
}: {
  rules: PayloadReplaceRule[];
  disabled?: boolean;
  onChange: (rules: PayloadReplaceRule[]) => void;
}) {
  const { t } = useTranslation();
  const list = rules || [];

  const addRule = () => {
    const next: PayloadReplaceRule = {
      id: makeClientId(),
      models: [{ id: makeClientId(), name: "", protocol: undefined }],
      targetMode: "role",
      role: "user",
      all: true,
      positionsText: "1",
      pathsText: "",
      replacements: [{ id: makeClientId(), mode: "literal", source: "", replacement: "" }],
    };
    onChange([...list, next]);
  };

  const updateRule = (ruleIndex: number, patch: Partial<PayloadReplaceRule>) => {
    onChange(list.map((rule, idx) => (idx === ruleIndex ? { ...rule, ...patch } : rule)));
  };

  const removeRule = (ruleIndex: number) => {
    onChange(list.filter((_, idx) => idx !== ruleIndex));
  };

  const updateModels = (
    ruleIndex: number,
    updater: (models: PayloadModelEntry[]) => PayloadModelEntry[],
  ) => {
    onChange(
      list.map((rule, idx) =>
        idx === ruleIndex ? { ...rule, models: updater(rule.models || []) } : rule,
      ),
    );
  };

  const updateReplacements = (
    ruleIndex: number,
    updater: (items: PayloadReplacementEntry[]) => PayloadReplacementEntry[],
  ) => {
    onChange(
      list.map((rule, idx) =>
        idx === ruleIndex ? { ...rule, replacements: updater(rule.replacements || []) } : rule,
      ),
    );
  };

  return (
    <div className={surface({ radius: "2xl" })}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-sn-label">
            {t("config_ui.payload.replace.title")}
          </h3>
          <p className="mt-0.5 text-xs leading-5 text-sn-label3">
            {t("config_ui.payload.replace.desc")}
            <code className="ml-1.5 rounded-md bg-sn-subtle px-1.5 py-px font-mono text-2xs">
              payload.replace
            </code>
          </p>
        </div>
        <div className="shrink-0">
          <Button size="sm" onClick={addRule} disabled={disabled}>
            <Plus size={14} />
            {t("visual_config.add_rule")}
          </Button>
        </div>
      </div>

      <div className="px-5 pb-5">
        {list.length === 0 ? (
          <div className="rounded-xl border border-sn-line bg-sn-raised px-4 py-6 text-center text-sm text-sn-label3">
            {t("visual_config.no_rules")}
          </div>
        ) : (
          <div className="space-y-4">
            {list.map((rule, ruleIndex) => (
              <div
                key={rule.id}
                className="space-y-4 rounded-xl border border-sn-line bg-sn-raised p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-sn-label">
                    {t("visual_config.rule_n", { n: ruleIndex + 1 })}
                  </div>
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    onClick={() => removeRule(ruleIndex)}
                    disabled={disabled}
                  >
                    <Trash2 size={14} />
                    {t("visual_config.delete_rule")}
                  </Button>
                </div>

                {/* Models */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-sn-label2">
                      {t("visual_config.match_models")}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        updateModels(ruleIndex, (m) => [
                          ...m,
                          { id: makeClientId(), name: "", protocol: undefined },
                        ])
                      }
                      disabled={disabled}
                    >
                      <Plus size={14} />
                      {t("visual_config.add_model_btn")}
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {(rule.models || []).map((model, modelIndex) => (
                      <div key={model.id} className="grid gap-2 lg:grid-cols-[1fr_180px_auto]">
                        <TextInput
                          value={model.name}
                          onChange={(e) => {
                            const name = e.currentTarget.value;
                            updateModels(ruleIndex, (models) =>
                              models.map((it, idx) => (idx === modelIndex ? { ...it, name } : it)),
                            );
                          }}
                          placeholder={t("visual_config.model_name")}
                          disabled={disabled}
                        />
                        <Select
                          value={(model.protocol ?? "") as string}
                          onChange={(value) =>
                            updateModels(ruleIndex, (models) =>
                              models.map((it, idx) =>
                                idx === modelIndex
                                  ? {
                                      ...it,
                                      protocol: (value || undefined) as PayloadProtocol | undefined,
                                    }
                                  : it,
                              ),
                            )
                          }
                          options={VISUAL_CONFIG_PROTOCOL_OPTIONS.map((opt) => ({
                            value: opt.value,
                            label: opt.label,
                          }))}
                          aria-label="Protocol"
                          className={disabled ? "pointer-events-none opacity-60" : undefined}
                        />
                        <Button
                          variant="ghost-danger"
                          size="sm"
                          onClick={() =>
                            updateModels(ruleIndex, (models) =>
                              models.filter((_, idx) => idx !== modelIndex),
                            )
                          }
                          disabled={disabled || (rule.models || []).length <= 1}
                        >
                          <Trash2 size={14} />
                          {t("visual_config.btn_delete")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Target selector */}
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-sn-label2">
                      {t("config_ui.payload.replace.target_mode")}
                    </span>
                    <Select
                      value={rule.targetMode}
                      onChange={(val) =>
                        updateRule(ruleIndex, {
                          targetMode: (val === "paths" ? "paths" : "role") as PayloadReplaceTargetMode,
                        })
                      }
                      options={[
                        { value: "role", label: t("config_ui.payload.replace.target_role") },
                        { value: "paths", label: t("config_ui.payload.replace.target_paths") },
                      ]}
                      aria-label={t("config_ui.payload.replace.target_mode")}
                      className="w-full"
                    />
                  </div>

                  {rule.targetMode === "paths" ? (
                    <div className="space-y-1 md:col-span-2">
                      <span className="text-xs font-medium text-sn-label2">
                        {t("config_ui.payload.replace.paths_label")}
                      </span>
                      <TextInput
                        value={rule.pathsText}
                        onChange={(e) =>
                          updateRule(ruleIndex, { pathsText: e.currentTarget.value })
                        }
                        placeholder="messages.0.content, instructions"
                        disabled={disabled}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-sn-label2">
                          {t("config_ui.payload.replace.role_label")}
                        </span>
                        <Select
                          value={rule.role}
                          onChange={(val) =>
                            updateRule(ruleIndex, {
                              role: (val === "system" || val === "developer"
                                ? val
                                : "user") as PayloadReplaceRole,
                            })
                          }
                          options={[
                            { value: "user", label: "user" },
                            { value: "system", label: "system" },
                            { value: "developer", label: "developer" },
                          ]}
                          aria-label={t("config_ui.payload.replace.role_label")}
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-sn-label2">
                            {t("config_ui.payload.replace.all_messages")}
                          </span>
                          <ToggleSwitch
                            checked={rule.all}
                            disabled={disabled}
                            onCheckedChange={(checked: boolean) =>
                              updateRule(ruleIndex, { all: checked })
                            }
                          />
                        </div>
                        {!rule.all ? (
                          <TextInput
                            value={rule.positionsText}
                            onChange={(e) =>
                              updateRule(ruleIndex, { positionsText: e.currentTarget.value })
                            }
                            placeholder="1, 2"
                            disabled={disabled}
                          />
                        ) : null}
                      </div>
                    </>
                  )}
                </div>

                {/* Replacements */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-sn-label2">
                      {t("config_ui.payload.replace.items_label")}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        updateReplacements(ruleIndex, (items) => [
                          ...items,
                          { id: makeClientId(), mode: "literal", source: "", replacement: "" },
                        ])
                      }
                      disabled={disabled}
                    >
                      <Plus size={14} />
                      {t("common.add")}
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {(rule.replacements || []).map((item, itemIndex) => (
                      <div
                        key={item.id}
                        className="grid gap-2 lg:grid-cols-[130px_1fr_1fr_auto]"
                      >
                        <Select
                          value={item.mode}
                          onChange={(val) =>
                            updateReplacements(ruleIndex, (items) =>
                              items.map((it, idx) =>
                                idx === itemIndex
                                  ? { ...it, mode: val === "regex" ? "regex" : "literal" }
                                  : it,
                              ),
                            )
                          }
                          options={[
                            { value: "literal", label: t("config_ui.payload.replace.mode_literal") },
                            { value: "regex", label: t("config_ui.payload.replace.mode_regex") },
                          ]}
                          aria-label={t("config_ui.payload.replace.items_label")}
                        />
                        <TextInput
                          value={item.source}
                          onChange={(e) => {
                            const source = e.currentTarget.value;
                            updateReplacements(ruleIndex, (items) =>
                              items.map((it, idx) => (idx === itemIndex ? { ...it, source } : it)),
                            );
                          }}
                          placeholder={
                            item.mode === "regex"
                              ? t("config_ui.payload.replace.pattern_placeholder")
                              : t("config_ui.payload.replace.from_placeholder")
                          }
                          disabled={disabled}
                        />
                        <TextInput
                          value={item.replacement}
                          onChange={(e) => {
                            const replacement = e.currentTarget.value;
                            updateReplacements(ruleIndex, (items) =>
                              items.map((it, idx) =>
                                idx === itemIndex ? { ...it, replacement } : it,
                              ),
                            );
                          }}
                          placeholder={t("config_ui.payload.replace.to_placeholder")}
                          disabled={disabled}
                        />
                        <Button
                          variant="ghost-danger"
                          size="sm"
                          onClick={() =>
                            updateReplacements(ruleIndex, (items) =>
                              items.filter((_, idx) => idx !== itemIndex),
                            )
                          }
                          disabled={disabled}
                        >
                          <Trash2 size={14} />
                          {t("visual_config.btn_delete")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
