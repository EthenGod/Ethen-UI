"use client";

import { useIsSSR, mergeRefs } from "../lib/react-tools.js";
import { Description } from "@heroui/react/description";
import { FieldError } from "@heroui/react/field-error";
import { Input, type InputProps } from "@heroui/react/input";
import { Label } from "@heroui/react/label";
import { ListBox } from "@heroui/react/list-box";
import { SearchField, type SearchFieldProps } from "@heroui/react/search-field";
import type { SelectProps } from "@heroui/react/select";
import { Switch, type SwitchProps } from "@heroui/react/switch";
import { TextField, type TextFieldProps } from "@heroui/react/textfield";
import { Search, X } from "../icons/index.js";
import { useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import type { PressEvent } from "react-aria";
import { FieldInputContext } from "react-aria-components/Autocomplete";
import { SearchFieldContext } from "react-aria-components/SearchField";
import { TextFieldContext } from "react-aria-components/TextField";
import { fieldMessage } from "./field-message.js";
import { ScrollArea } from "./scroll-area.js";
import { Select } from "./select.js";
import { guardDisabledSwitch } from "../lib/switch-guard.js";
import { cn } from "../lib/cn.js";

export interface FieldProps
  extends Omit<TextFieldProps, "children" | "className" | "onChange" | "ref" | "fullWidth"> {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  placeholder?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  inputClassName?: string;
  /** The ref points to the editable input, not the field container. */
  ref?: Ref<HTMLInputElement>;
  /** Extra input attributes, such as inputMode or min/max/step. */
  inputProps?: Omit<
    InputProps,
    "children" | "value" | "defaultValue" | "onChange" | "name" | "ref" | "type" | "placeholder" | "disabled" | "readOnly" | "required"
  >;
}

/** Keep edits made between server paint and hydration. React Aria controls the DOM
 * even for defaultValue, so its first render after hydration can erase those edits. */
function useTextBinding(
  { value, defaultValue }: Pick<FieldProps, "value" | "defaultValue">,
  onChange: FieldProps["onValueChange"],
  ref: FieldProps["ref"],
  hasOwner: boolean,
) {
  const server = useIsSSR();
  const autocomplete = useContext(FieldInputContext);
  const [draft, setDraft] = useState(() =>
    server && value === undefined && !hasOwner && !autocomplete ? defaultValue ?? "" : undefined,
  );
  const input = useRef<HTMLInputElement>(null);
  // Values from a parent field, autocomplete, or a controlled consumer stay with that owner.
  const active = draft !== undefined && value === undefined;
  const inputRef = useMemo(() => active ? mergeRefs(input, ref) : ref, [active, ref]);
  const checked = useRef(false);

  useLayoutEffect(() => {
    const node = input.current;
    if (checked.current || !node || !active) return;
    checked.current = true;
    if (node.value === draft || node.readOnly || node.disabled || node.type === "file") return;
    // A browser can sanitize the initial value, e.g. an invalid number or an email with spaces.
    const baseline = node.cloneNode(false) as HTMLInputElement;
    baseline.value = draft;
    if (node.value === baseline.value) return;
    setDraft(node.value);
    onChange?.(node.value);
  }, [active, draft, onChange]);

  if (!active) return { ref, props: { onChange } };
  return {
    ref: inputRef,
    props: {
      value: draft,
      onChange(next: string) {
        setDraft(next);
        onChange?.(next);
      },
    },
  };
}

/** A labeled single-line field with React Aria validation and reset behavior. */
export function Field({
  label,
  description,
  error,
  placeholder,
  onValueChange,
  className,
  inputClassName,
  inputProps,
  ref,
  isInvalid,
  ...props
}: FieldProps) {
  const binding = useTextBinding(props, onValueChange, ref, useContext(TextFieldContext) != null);
  const inputStyle = inputProps?.className;
  return (
    <TextField
      {...props}
      fullWidth
      className={cn("eu-field", className)}
      isInvalid={Boolean(error) || isInvalid}
      {...binding.props}
    >
      <Label>{label}</Label>
      <Input
        {...inputProps}
        ref={binding.ref}
        className={typeof inputStyle === "function"
          ? state => cn("eu-field__input", inputClassName, inputStyle(state))
          : cn("eu-field__input", inputClassName, inputStyle)}
        placeholder={placeholder}
      />
      {description && !error ? <Description>{description}</Description> : null}
      <FieldError>{fieldMessage(error)}</FieldError>
    </TextField>
  );
}

export interface ToggleFieldProps
  extends Omit<SwitchProps, "children" | "className"> {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  className?: string;
}

/** A complete switch row, including the accessible label and optional help text. */
export function ToggleField({
  label,
  description,
  error,
  className,
  isInvalid,
  ...props
}: ToggleFieldProps) {
  return (
    <Switch
      {...props}
      className={cn("eu-toggle-field", className)}
      isInvalid={Boolean(error) || isInvalid}
    >
      <Switch.Content className="eu-toggle-field__control" onPointerDownCapture={guardDisabledSwitch}>
        <Label className="eu-toggle-field__label">{label}</Label>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
      {description && !error ? <Description>{description}</Description> : null}
      <FieldError>{fieldMessage(error)}</FieldError>
    </Switch>
  );
}

export interface SelectFieldItem {
  id: string;
  label: string;
  description?: ReactNode;
  isDisabled?: boolean;
}

export interface SelectFieldProps
  extends Omit<
    SelectProps<SelectFieldItem>,
    | "children"
    | "items"
    | "value"
    | "defaultValue"
    | "onChange"
    | "className"
    | "selectionMode"
    | "disabledKeys"
    | "fullWidth"
  > {
  label: ReactNode;
  items: readonly SelectFieldItem[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  description?: ReactNode;
  error?: ReactNode;
  className?: string;
  triggerRef?: Ref<HTMLButtonElement>;
}

/** Single-selection field. Use the raw Select composition for multiple selection. */
export function SelectField({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  description,
  error,
  className,
  triggerRef,
  placeholder = "请选择",
  isInvalid,
  ...props
}: SelectFieldProps) {
  // Changing the form value or the opening gesture does not change the
  // option collection. Keep both its JSX and its disabled keys stable.
  const collection = useMemo(() => {
    const disabledKeys: string[] = [];
    const options = items.map(item => {
      if (item.isDisabled) disabledKeys.push(item.id);
      return (
        <ListBox.Item key={item.id} id={item.id} textValue={item.label} aria-label={item.label}>
          <Label>{item.label}</Label>
          {item.description ? <Description>{item.description}</Description> : null}
        </ListBox.Item>
      );
    });
    return { disabledKeys, options };
  }, [items]);
  const [openingInput, setOpeningInput] = useState<PressEvent["pointerType"]>();
  return (
    <Select<SelectFieldItem>
      {...props}
      fullWidth
      className={cn("eu-select-field", className)}
      value={value}
      defaultValue={defaultValue}
      onChange={(next) => onValueChange?.(next == null ? null : String(next))}
      disabledKeys={collection.disabledKeys}
      isInvalid={Boolean(error) || isInvalid}
      placeholder={placeholder}
    >
      <Label>{label}</Label>
      <Select.Trigger
        ref={triggerRef}
        onPressStart={({ pointerType, target }) => {
          if (target.getAttribute("aria-expanded") !== "true") setOpeningInput(pointerType);
        }}
        onKeyDown={event => {
          // Arrow keys open the list directly, without firing a press event.
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key) &&
              event.currentTarget.getAttribute("aria-expanded") !== "true") {
            setOpeningInput("keyboard");
          }
        }}
      >
        {/* Reusing the option's Label inside the trigger registers a second
            field label. Clearing the selection then unregisters both. */}
        <Select.Value>
          {({ isPlaceholder, defaultChildren, selectedText }) => isPlaceholder ? defaultChildren : selectedText}
        </Select.Value>
        <Select.Indicator />
      </Select.Trigger>
      {description && !error ? <Description>{description}</Description> : null}
      <FieldError>{fieldMessage(error)}</FieldError>
      <Select.Popover
        placement="bottom start"
        containerPadding={12}
        className="eu-select-field__popover"
        data-opening-input={openingInput}
      >
        <ScrollArea>
          <ListBox>{collection.options}</ListBox>
        </ScrollArea>
      </Select.Popover>
    </Select>
  );
}

export interface SearchInputProps
  extends Omit<SearchFieldProps, "children" | "className" | "onChange" | "ref" | "fullWidth"> {
  /** Accessible name. Visually hidden by default to keep toolbars compact. */
  label?: string;
  placeholder?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  ref?: Ref<HTMLInputElement>;
  clearLabel?: string;
  /** Native attributes and ARIA relationships for the editable search control. */
  inputProps?: FieldProps["inputProps"];
}

/** Search input with a real accessible label, keyboard support and a clear action. */
export function SearchInput({
  label = "搜索",
  placeholder = "搜索…",
  clearLabel = "清除搜索",
  onValueChange,
  className,
  inputProps,
  ref,
  ...props
}: SearchInputProps) {
  const binding = useTextBinding(props, onValueChange, ref, useContext(SearchFieldContext) != null);
  return (
    <SearchField
      {...props}
      fullWidth
      className={cn("eu-search-input", className)}
      {...binding.props}
    >
      <SearchField.Group>
        <Label className="eu-search-input__label">
          <span className="eu-visually-hidden">{label}</span>
          <SearchField.SearchIcon aria-hidden="true"><Search size={16} data-eu-icon-action="focus" /></SearchField.SearchIcon>
        </Label>
        <SearchField.Input {...inputProps} ref={binding.ref} placeholder={placeholder} />
        <SearchField.ClearButton aria-label={clearLabel}><X aria-hidden="true" size={14} data-eu-icon-action="dismiss" /></SearchField.ClearButton>
      </SearchField.Group>
    </SearchField>
  );
}
