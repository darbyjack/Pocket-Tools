import DateTimePicker from "@expo/ui/community/datetime-picker";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import type {
  MultiSelectSetting as MultiSelectSettingDefinition,
  SerializableValue,
  SettingDefinition,
} from "../model";
import {
  LIVE_NUMERIC_INPUT_DEBOUNCE_MILLISECONDS,
  type SettingChangeOptions,
} from "../runtime/setting-update-queue.ts";
import {
  dateStringToLocalDate,
  dateTimeStringToDate,
  localDateToDateString,
} from "../runtime/date-values.ts";
import type { NumberInputDecimalPlaces } from "../runtime/sdk12-number-input-model.ts";
import { moneyCurrencySymbol } from "../runtime/display-format.ts";
import { triggerHaptic } from "../runtime/haptics.ts";
import { normalizeMultiSelectValue, selectValueKey } from "../runtime/sdk12-multiselect.ts";
import {
  DEFAULT_MULTILINE_LINES,
  multilineInputHeight,
  type MultilineLineCount,
} from "./multiline-input-layout.ts";
import {
  formatNumberInputValue,
  parseCompleteNumberInputDraft,
  parseNumberInputDraft,
  stepNumberInputValue,
} from "./number-input-hints.ts";
import { useThemeStyles } from "./ThemeProvider.tsx";
import { radii, type ThemeColors } from "./theme.ts";

interface SettingControlProps {
  readonly name: string;
  readonly definition: SettingDefinition;
  readonly value: SerializableValue;
  readonly label?: string;
  readonly placeholder?: string;
  readonly multiline?: boolean;
  readonly minLines?: MultilineLineCount;
  readonly step?: number;
  readonly decimalPlaces?: NumberInputDecimalPlaces;
  readonly compact?: boolean;
  readonly onChange: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
}

export function SettingControl({
  name,
  definition,
  value,
  label = definition.label,
  placeholder,
  multiline = false,
  minLines,
  step,
  decimalPlaces,
  compact = false,
  onChange,
}: SettingControlProps) {
  const styles = useThemeStyles(createStyles);
  if (definition.type === "boolean") {
    return (
      <View style={styles.toggleRow}>
        <View style={styles.copy}>
          <Text style={styles.label}>{label}</Text>
          {definition.description === undefined ? null : (
            <Text style={styles.description}>{definition.description}</Text>
          )}
        </View>
        <Switch
          {...(definition.description === undefined
            ? {}
            : { accessibilityHint: definition.description })}
          accessibilityLabel={label}
          value={value === true}
          onValueChange={(nextValue) => void onChange(name, nextValue)}
        />
      </View>
    );
  }

  if (definition.type === "select") {
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{label}</Text>
        {definition.description === undefined ? null : (
          <Text style={styles.description}>{definition.description}</Text>
        )}
        <View style={styles.optionRow}>
          {definition.options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={`${typeof option.value}:${String(option.value)}`}
                accessibilityLabel={`${label}: ${option.label}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  triggerHaptic("selection");
                  void onChange(name, option.value);
                }}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  if (definition.type === "multi-select") {
    return (
      <MultiSelectSetting
        name={name}
        definition={definition}
        value={value}
        label={label}
        onChange={onChange}
      />
    );
  }

  if (definition.type === "date" || definition.type === "datetime") {
    return (
      <TemporalSetting
        name={name}
        definition={definition}
        value={typeof value === "string" ? value : definition.default}
        label={label}
        onChange={onChange}
      />
    );
  }

  if (definition.type === "text") {
    return (
      <TextSetting
        name={name}
        definition={definition}
        value={typeof value === "string" ? value : definition.default}
        label={label}
        multiline={multiline}
        compact={compact}
        {...(minLines === undefined ? {} : { minLines })}
        {...(placeholder === undefined ? {} : { placeholder })}
        onChange={onChange}
      />
    );
  }

  return (
    <NumberSetting
      name={name}
      definition={definition}
      value={typeof value === "number" ? value : definition.default}
      label={label}
      compact={compact}
      {...(step === undefined ? {} : { step })}
      {...(decimalPlaces === undefined ? {} : { decimalPlaces })}
      onChange={onChange}
    />
  );
}

interface MultiSelectSettingProps {
  readonly name: string;
  readonly definition: MultiSelectSettingDefinition;
  readonly value: SerializableValue;
  readonly label: string;
  readonly onChange: (name: string, value: SerializableValue) => Promise<void>;
}

function MultiSelectSetting({ name, definition, value, label, onChange }: MultiSelectSettingProps) {
  const styles = useThemeStyles(createStyles);
  let persistedValues = definition.default;
  try {
    persistedValues = normalizeMultiSelectValue(definition, value, `settings.${name}`);
  } catch {
    persistedValues = definition.default;
  }

  const persistedSignature = JSON.stringify(persistedValues.map(selectValueKey));
  const [draftSignature, setDraftSignature] = useState(persistedSignature);
  useEffect(() => setDraftSignature(persistedSignature), [persistedSignature]);

  const draftKeys = new Set<string>(JSON.parse(draftSignature) as string[]);
  const draftValues = definition.options
    .filter((option) => draftKeys.has(selectValueKey(option.value)))
    .map((option) => option.value);
  const minimum = definition.minSelections ?? 0;
  const maximum = definition.maxSelections ?? definition.options.length;
  const valid = draftValues.length >= minimum && draftValues.length <= maximum;
  const changed = draftSignature !== persistedSignature;
  const selectionHint =
    minimum === maximum
      ? `Select exactly ${minimum} option${minimum === 1 ? "" : "s"}`
      : `Select between ${minimum} and ${maximum} options`;

  const toggle = (key: string, selected: boolean) => {
    const nextKeys = new Set(draftKeys);
    if (selected) nextKeys.delete(key);
    else nextKeys.add(key);
    setDraftSignature(JSON.stringify([...nextKeys]));
  };

  const commit = () => {
    if (!changed || !valid) return;
    void onChange(name, draftValues);
  };

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {definition.description === undefined ? null : (
        <Text style={styles.description}>{definition.description}</Text>
      )}
      <Text accessibilityLiveRegion="polite" style={styles.selectionSummary}>
        {draftValues.length} selected. {selectionHint}.
      </Text>
      <View style={styles.optionRow}>
        {definition.options.map((option) => {
          const key = selectValueKey(option.value);
          const selected = draftKeys.has(key);
          const disabled = !selected && draftValues.length >= maximum;
          return (
            <Pressable
              key={key}
              accessibilityHint={selectionHint}
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => {
                triggerHaptic("selection");
                toggle(key, selected);
              }}
              style={[
                styles.option,
                selected && styles.optionSelected,
                disabled && styles.optionDisabled,
              ]}
            >
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.multiSelectActions}>
        <Pressable
          accessibilityLabel="Discard changes"
          accessibilityRole="button"
          accessibilityState={{ disabled: !changed }}
          disabled={!changed}
          onPress={() => setDraftSignature(persistedSignature)}
          style={[styles.secondaryAction, !changed && styles.optionDisabled]}
        >
          <Text style={styles.secondaryActionText}>Discard</Text>
        </Pressable>
        <Pressable
          accessibilityHint={valid ? "Save selected options" : selectionHint}
          accessibilityLabel="Apply selected options"
          accessibilityRole="button"
          accessibilityState={{ disabled: !changed || !valid }}
          disabled={!changed || !valid}
          onPress={commit}
          style={[styles.applyAction, (!changed || !valid) && styles.optionDisabled]}
        >
          <Text style={styles.applyActionText}>Apply</Text>
        </Pressable>
      </View>
    </View>
  );
}

interface TemporalSettingProps {
  readonly name: string;
  readonly definition: Extract<SettingDefinition, { readonly type: "date" | "datetime" }>;
  readonly value: string;
  readonly label: string;
  readonly onChange: (name: string, value: SerializableValue) => Promise<void>;
}

function TemporalSetting({ name, definition, value, label, onChange }: TemporalSettingProps) {
  const styles = useThemeStyles(createStyles);
  const [showPicker, setShowPicker] = useState(false);
  const selectedDate =
    definition.type === "date" ? dateStringToLocalDate(value) : dateTimeStringToDate(value);
  const minimumDate =
    definition.min === undefined
      ? undefined
      : definition.type === "date"
        ? dateStringToLocalDate(definition.min)
        : dateTimeStringToDate(definition.min);
  const maximumDate =
    definition.max === undefined
      ? undefined
      : definition.type === "date"
        ? dateStringToLocalDate(definition.max)
        : dateTimeStringToDate(definition.max);

  const displayValue =
    definition.type === "date"
      ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(selectedDate)
      : new Intl.DateTimeFormat(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(selectedDate);

  const commit = (nextDate: Date) => {
    setShowPicker(false);
    if (definition.type === "date") {
      void onChange(name, localDateToDateString(nextDate));
      return;
    }

    const normalized = new Date(nextDate);
    normalized.setSeconds(0, 0);
    void onChange(name, normalized.toISOString());
  };

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {definition.description === undefined ? null : (
        <Text style={styles.description}>{definition.description}</Text>
      )}
      <Pressable
        accessibilityHint={definition.type === "date" ? "Choose a date" : "Choose a date and time"}
        accessibilityLabel={`${label}: ${displayValue}`}
        accessibilityRole="button"
        onPress={() => setShowPicker(true)}
        style={styles.pickerButton}
      >
        <Text style={styles.pickerValue}>{displayValue}</Text>
      </Pressable>
      {showPicker ? (
        <DateTimePicker
          {...(maximumDate === undefined ? {} : { maximumDate })}
          {...(minimumDate === undefined ? {} : { minimumDate })}
          mode={definition.type === "date" ? "date" : "datetime"}
          onDismiss={() => setShowPicker(false)}
          onValueChange={(_event, nextDate) => commit(nextDate)}
          presentation="dialog"
          value={selectedDate}
        />
      ) : null}
    </View>
  );
}

interface TextSettingProps {
  readonly name: string;
  readonly definition: Extract<SettingDefinition, { readonly type: "text" }>;
  readonly value: string;
  readonly label: string;
  readonly placeholder?: string;
  readonly multiline: boolean;
  readonly minLines?: MultilineLineCount;
  readonly compact: boolean;
  readonly onChange: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
}

function TextSetting({
  name,
  definition,
  value,
  label,
  placeholder,
  multiline,
  minLines,
  compact,
  onChange,
}: TextSettingProps) {
  const styles = useThemeStyles(createStyles);
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) setDraft(value);
  }, [value]);

  const publish = (nextDraft: string, debounce = false) => {
    const maximum = definition.maxLength ?? 10_000;
    const minimum = definition.minLength ?? 0;
    if (nextDraft.length < minimum || nextDraft.length > maximum) return;
    void onChange(name, nextDraft, debounce ? { debounce: true } : undefined).catch(
      () => undefined,
    );
  };

  const commit = () => {
    focusedRef.current = false;
    setFocused(false);
    const maximum = definition.maxLength ?? 10_000;
    const constrained = draft.slice(0, maximum);
    if (constrained.length < (definition.minLength ?? 0)) {
      setDraft(value);
      return;
    }
    setDraft(constrained);
    publish(constrained);
  };

  const visibleLines = minLines ?? DEFAULT_MULTILINE_LINES;

  return (
    <View style={[styles.field, compact ? styles.compactField : null]}>
      <Text style={styles.label}>{label}</Text>
      {definition.description === undefined ? null : (
        <Text style={styles.description}>{definition.description}</Text>
      )}
      <TextInput
        {...(multiline ? { accessibilityHint: "Enter multiple lines of text" } : {})}
        accessibilityLabel={label}
        // Multiline: the return key inserts a newline instead of submitting
        // and blurring. Single-line: "done" submits and commits on blur,
        // which keeps the focused-state bookkeeping below consistent.
        {...(multiline ? { blurOnSubmit: false } : {})}
        {...(definition.maxLength === undefined ? {} : { maxLength: definition.maxLength })}
        multiline={multiline}
        returnKeyType={multiline ? "default" : "done"}
        {...(multiline ? { numberOfLines: visibleLines, scrollEnabled: true } : {})}
        onBlur={commit}
        onChangeText={(nextDraft) => {
          setDraft(nextDraft);
          publish(nextDraft, true);
        }}
        onFocus={() => {
          focusedRef.current = true;
          setFocused(true);
        }}
        {...(multiline ? {} : { onSubmitEditing: commit })}
        {...(placeholder === undefined ? {} : { placeholder })}
        style={[
          styles.input,
          multiline ? styles.multilineInput : null,
          multiline ? { height: multilineInputHeight(visibleLines) } : null,
          focused ? styles.inputFocused : null,
        ]}
        {...(multiline ? { textAlignVertical: "top" as const } : {})}
        value={draft}
      />
    </View>
  );
}

interface NumberSettingProps {
  readonly name: string;
  readonly definition: Extract<SettingDefinition, { readonly type: "number" | "money" }>;
  readonly value: number;
  readonly label: string;
  readonly step?: number;
  readonly decimalPlaces?: NumberInputDecimalPlaces;
  readonly compact: boolean;
  readonly onChange: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
}

function NumberSetting({
  name,
  definition,
  value,
  label,
  step,
  decimalPlaces,
  compact,
  onChange,
}: NumberSettingProps) {
  const styles = useThemeStyles(createStyles);
  const [draft, setDraft] = useState(formatNumberInputValue(value, decimalPlaces));
  const [focused, setFocused] = useState(false);
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) setDraft(formatNumberInputValue(value, decimalPlaces));
  }, [decimalPlaces, value]);

  const normalizationOptions = {
    ...(definition.min === undefined ? {} : { min: definition.min }),
    ...(definition.max === undefined ? {} : { max: definition.max }),
    ...(decimalPlaces === undefined ? {} : { decimalPlaces }),
  };

  const publish = (nextValue: number) => {
    setDraft(formatNumberInputValue(nextValue, decimalPlaces));
    void onChange(name, nextValue).catch(() => undefined);
  };

  const commit = () => {
    focusedRef.current = false;
    setFocused(false);
    const parsed = parseNumberInputDraft(draft, normalizationOptions);
    if (parsed === undefined) {
      setDraft(formatNumberInputValue(value, decimalPlaces));
      return;
    }
    publish(parsed);
  };

  const adjust = (direction: -1 | 1) => {
    if (step === undefined) return;
    const draftValue = parseNumberInputDraft(draft, normalizationOptions) ?? value;
    const nextValue = stepNumberInputValue(draftValue, direction, {
      ...normalizationOptions,
      step,
    });
    if (nextValue === undefined) {
      setDraft(formatNumberInputValue(value, decimalPlaces));
      return;
    }
    triggerHaptic("stepper");
    publish(nextValue);
  };

  const currentStepValue = parseNumberInputDraft(draft, normalizationOptions) ?? value;
  const stepOptions = step === undefined ? undefined : { ...normalizationOptions, step };
  const decreaseDisabled =
    stepOptions === undefined ||
    stepNumberInputValue(currentStepValue, -1, stepOptions) === currentStepValue;
  const increaseDisabled =
    stepOptions === undefined ||
    stepNumberInputValue(currentStepValue, 1, stepOptions) === currentStepValue;

  const stepLabel = step === undefined ? undefined : formatNumberInputValue(step, decimalPlaces);
  const accessibilityHint =
    stepLabel === undefined
      ? "Enter a numeric value"
      : `Enter a numeric value or adjust it by ${stepLabel}`;
  const numericInput = (
    <TextInput
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      autoCapitalize="none"
      autoCorrect={false}
      inputMode={decimalPlaces === 0 ? "numeric" : "decimal"}
      keyboardType={decimalPlaces === 0 ? "number-pad" : "decimal-pad"}
      returnKeyType="done"
      onBlur={commit}
      onChangeText={(nextDraft) => {
        setDraft(nextDraft);
        const nextValue = parseCompleteNumberInputDraft(nextDraft, normalizationOptions);
        if (nextValue !== undefined) {
          void onChange(name, nextValue, {
            debounce: true,
            debounceMilliseconds: LIVE_NUMERIC_INPUT_DEBOUNCE_MILLISECONDS,
          }).catch(() => undefined);
        }
      }}
      onFocus={() => {
        focusedRef.current = true;
        setFocused(true);
      }}
      onSubmitEditing={commit}
      style={[
        styles.input,
        styles.numberInput,
        styles.tabularNumbers,
        definition.type === "money" ? styles.moneyInputText : null,
        definition.type !== "money" && focused ? styles.inputFocused : null,
      ]}
      value={draft}
    />
  );

  return (
    <View
      style={[
        styles.field,
        compact ? styles.compactField : null,
        compact && styles.compactNumberField,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
      {definition.description === undefined ? null : (
        <Text style={styles.description}>{definition.description}</Text>
      )}
      <View style={styles.numberInputRow}>
        {stepLabel === undefined ? null : (
          <Pressable
            accessibilityLabel={`Decrease ${label} by ${stepLabel}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: decreaseDisabled }}
            disabled={decreaseDisabled}
            onPress={() => adjust(-1)}
            style={[styles.stepButton, decreaseDisabled ? styles.stepButtonDisabled : null]}
          >
            <Text style={styles.stepButtonText}>−</Text>
          </Pressable>
        )}
        {definition.type === "money" ? (
          <View style={[styles.moneyInput, focused ? styles.inputFocused : null]}>
            <Text accessible={false} style={[styles.moneySymbol, styles.tabularNumbers]}>
              {moneyCurrencySymbol}
            </Text>
            {numericInput}
          </View>
        ) : (
          numericInput
        )}
        {stepLabel === undefined ? null : (
          <Pressable
            accessibilityLabel={`Increase ${label} by ${stepLabel}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: increaseDisabled }}
            disabled={increaseDisabled}
            onPress={() => adjust(1)}
            style={[styles.stepButton, increaseDisabled ? styles.stepButtonDisabled : null]}
          >
            <Text style={styles.stepButtonText}>+</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    field: {
      gap: 8,
    },
    compactField: {
      flexBasis: "46%",
      flexGrow: 1,
      minWidth: 150,
    },
    // A compact number row needs 48dp stepper + gap + a three-digit value at
    // large font scales + gap + 48dp stepper (~196dp). Below that floor the
    // field stacks full-width (parent row wraps) instead of crushing the
    // input or the stepper touch targets.
    compactNumberField: {
      minWidth: 200,
    },
    toggleRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between",
    },
    copy: {
      flex: 1,
      gap: 4,
      minWidth: 0,
    },
    label: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "600",
    },
    description: {
      color: colors.textMuted,
      fontSize: 13,
    },
    selectionSummary: {
      color: colors.textMuted,
      fontSize: 12,
    },
    input: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      color: colors.text,
      fontSize: 17,
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    inputFocused: {
      borderColor: colors.brand,
    },
    multilineInput: {
      lineHeight: 24,
    },
    numberInputRow: {
      alignItems: "stretch",
      flexDirection: "row",
      // If a parent ever forces this row narrower than steppers + a
      // three-digit value, a stepper wraps intact to the next line rather
      // than the value input being crushed below a usable width.
      flexWrap: "wrap",
      gap: 8,
    },
    numberInput: {
      flex: 1,
      // Room for three digits plus padding at 100% font scale; the
      // TextInput scrolls horizontally past this instead of clipping.
      minWidth: 64,
    },
    moneyInput: {
      alignItems: "center",
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      flex: 1,
      flexDirection: "row",
      gap: 6,
      minHeight: 48,
      minWidth: 0,
      paddingHorizontal: 14,
    },
    moneyInputText: {
      backgroundColor: "transparent",
      borderWidth: 0,
      paddingHorizontal: 0,
    },
    moneySymbol: {
      color: colors.textMuted,
      fontSize: 17,
    },
    tabularNumbers: {
      fontVariant: ["tabular-nums"],
    },
    stepButton: {
      alignItems: "center",
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 12,
    },
    stepButtonText: {
      color: colors.text,
      fontSize: 24,
      fontWeight: "700",
    },
    stepButtonDisabled: {
      opacity: 0.42,
    },
    pickerButton: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    pickerValue: {
      color: colors.text,
      fontSize: 17,
      fontWeight: "600",
    },
    optionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    option: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      // A short chip label plus padding could otherwise be under 48dp wide.
      flexShrink: 1,
      maxWidth: "100%",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    optionSelected: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
    },
    optionDisabled: {
      opacity: 0.55,
    },
    optionText: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "600",
      textAlign: "center",
    },
    optionTextSelected: {
      color: colors.onBrand,
    },
    multiSelectActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "flex-end",
    },
    secondaryAction: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    secondaryActionText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
    },
    applyAction: {
      alignItems: "center",
      backgroundColor: colors.brand,
      borderRadius: radii.button,
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    applyActionText: {
      color: colors.onBrand,
      fontSize: 14,
      fontWeight: "700",
    },
  });
}
