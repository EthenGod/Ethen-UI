import { fireEvent, render } from "@testing-library/react";
import { StrictMode, createRef, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { FieldInputContext } from "react-aria-components/Autocomplete";
import { TextFieldContext } from "react-aria-components/TextField";
import { SearchFieldContext } from "react-aria-components/SearchField";
import { describe, expect, it, vi } from "vitest";
import { Field, SearchInput } from "../src/index.js";

function hydrateForm(field: ReactElement, draft?: string) {
  const container = document.body.appendChild(document.createElement("div"));
  const form = <StrictMode><form>{field}<button type="reset">重置</button></form></StrictMode>;
  container.innerHTML = renderToString(form);
  const input = container.querySelector("input")!;
  if (draft !== undefined) {
    input.focus();
    input.value = draft;
    input.setSelectionRange(0, 1);
  }
  const view = render(form, { container, hydrate: true });
  return { ...view, input };
}

describe.each([
  { name: "Field", Control: Field },
  { name: "SearchInput", Control: SearchInput },
])("$name hydration", ({ Control }) => {
  it("keeps edits made before hydration through submit, later edits and form reset", () => {
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    const { input, getByText, unmount } = hydrateForm(
      <Control ref={ref} name="title" label="标题" defaultValue="海岸" onValueChange={onChange} />,
      "新草稿",
    );
    expect(ref.current).toBe(input);
    expect(input).toHaveFocus();
    expect(input).toHaveValue("新草稿");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 1]);
    expect(new FormData(input.form!).get("title")).toBe("新草稿");
    expect(onChange.mock.calls).toEqual([["新草稿"]]);
    fireEvent.change(input, { target: { value: "再编辑" } });
    expect(input).toHaveValue("再编辑");
    fireEvent.click(getByText("重置"));
    expect(input).toHaveValue("海岸");
    expect(onChange.mock.calls).toEqual([["新草稿"], ["再编辑"], ["海岸"]]);
    unmount();
    expect(ref.current).toBeNull();
  });

  it("keeps a cleared value even without an onValueChange listener", () => {
    const { input } = hydrateForm(<Control label="标题" defaultValue="海岸" isRequired />, "");
    expect(input).toHaveValue("");
    expect(input.validity.valueMissing).toBe(true);
  });

  it("inherits an autocomplete value from React Aria", () => {
    const { input } = hydrateForm(
      <FieldInputContext value={{ value: "晴天" }}><Control label="标题" /></FieldInputContext>,
    );
    expect(input).toHaveValue("晴天");
  });

  it("keeps application values authoritative without notifying the owner", () => {
    const onChange = vi.fn();
    const { input } = hydrateForm(<Control label="标题" value="海岸" onValueChange={onChange} />, "临时");
    expect(input).toHaveValue("海岸");
    expect(onChange).not.toHaveBeenCalled();
  });
});

it("does not report native value sanitization as a user edit", () => {
  const onChange = vi.fn();
  const { input } = hydrateForm(<Field label="邮箱" type="email" defaultValue="  a@example.org  " onValueChange={onChange} />);
  expect(input).toHaveValue("a@example.org");
  expect(onChange).not.toHaveBeenCalled();
});

it("preserves values supplied by parent field contexts", () => {
  const field = hydrateForm(<TextFieldContext value={{ defaultValue: "海岸" }}><Field label="标题" /></TextFieldContext>);
  const search = hydrateForm(<SearchFieldContext value={{ value: "夜航" }}><SearchInput /></SearchFieldContext>);
  expect(field.input).toHaveValue("海岸");
  expect(search.input).toHaveValue("夜航");
});
