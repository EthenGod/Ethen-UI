import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Accordion,
  Button,
  ComboBox,
  DialogPanel,
  Field,
  FieldGroup,
  Input,
  Label,
  ListBox,
  Notice,
  Panel,
  Popover,
  SearchInput,
  SelectField,
  SettingRow,
  StatusBadge,
  Switch,
  Tabs,
  ToggleField,
  TooltipGroup,
} from "../src/components/index.js";

describe("ComboBox", () => {
  it("keeps the multiple-selection API and the editable input when a row is chosen", async () => {
    const user = userEvent.setup();
    const albums = [{ id: "sea", title: "海边" }, { id: "sun", title: "晚霞" }];
    const selected: string[][] = [];
    const props: ComboBox<(typeof albums)[number], "multiple">["Props"] = {
      defaultItems: albums,
      selectionMode: "multiple",
      defaultValue: ["sea"],
      onChange: keys => selected.push(keys.map(String)),
    };
    render(
      <ComboBox.Root {...props}>
        <Label>影集</Label>
        <ComboBox.InputGroup>
          <Input />
          <ComboBox.Trigger aria-label="选择影集" />
        </ComboBox.InputGroup>
        <ComboBox.Popover>
          <ListBox>{(item: (typeof albums)[number]) =>
            <ListBox.Item id={item.id} textValue={item.title}>{item.title}</ListBox.Item>}
          </ListBox>
        </ComboBox.Popover>
      </ComboBox.Root>,
    );
    const input = screen.getByRole("combobox", { name: "影集" });
    await user.click(screen.getByRole("button", { name: /选择影集/ }));
    await user.click(await screen.findByRole("option", { name: "晚霞" }));
    expect(selected).toEqual([["sea", "sun"]]);
    expect(input).toHaveFocus();
  });
});

describe("TooltipGroup", () => {
  it("does not skip the first delay when an earlier hint unmounts during warmup", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const pointer = { pointerType: "mouse" };
      const hover = (button: HTMLElement) => {
        fireEvent.pointerOver(button, pointer);
        fireEvent.pointerEnter(button, pointer);
        fireEvent.pointerMove(button, pointer);
      };
      const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
      const view = (preview: boolean) => <TooltipGroup>
        {preview && <TooltipGroup.Item label="打开影集"><Button>预览</Button></TooltipGroup.Item>}
        <TooltipGroup.Item label="复制链接"><Button>分享</Button></TooltipGroup.Item>
      </TooltipGroup>;
      const { rerender } = render(view(true));
      hover(screen.getByRole("button", { name: "预览" }));
      advance(100);
      rerender(view(false));
      advance(650);
      const next = screen.getByRole("button", { name: "分享" });
      hover(next);
      advance(100);
      expect(next).not.toHaveAttribute("aria-describedby");
      advance(450);
      expect(next).toHaveAccessibleDescription("复制链接");
      fireEvent.pointerOut(next, pointer);
      advance(900);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps an updated label but drops the hint when its focused button is replaced", async () => {
    const user = userEvent.setup();
    const view = (key: string, label: string) => <TooltipGroup>
      <TooltipGroup.Item label={label}><Button key={key}>预览</Button></TooltipGroup.Item>
    </TooltipGroup>;
    const { rerender } = render(view("a", "打开影集"));
    await user.tab();
    const tip = await screen.findByRole("tooltip");
    rerender(view("a", "打开照片"));
    expect(screen.getByRole("tooltip")).toBe(tip);
    expect(screen.getByRole("button")).toHaveAccessibleDescription("打开照片");
    rerender(view("b", "打开文件"));
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-describedby");
  });
});

describe("Accordion", () => {
  it("preserves the panel ref and returns focus to its own trigger on external close", () => {
    const root = createRef<HTMLDivElement>();
    const release = vi.fn();
    const ref = vi.fn((node: HTMLDivElement | null) => node ? release : undefined);
    const view = (expanded: boolean) => <Accordion.Root ref={root} expandedKeys={expanded ? ["team"] : []}>
      <Accordion.Item id="team">
        <Accordion.Heading><Accordion.Trigger>共享</Accordion.Trigger></Accordion.Heading>
        <Accordion.Panel ref={ref} role="region" className="sheet">
          <Accordion.Body><input aria-label="影集名" defaultValue="南京" /></Accordion.Body>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>;
    const { rerender, unmount } = render(view(true));
    const field = screen.getByRole("textbox");
    const panel = screen.getByRole("region", { name: "共享" });
    expect(root.current).toContainElement(panel);
    expect(panel).toHaveClass("sheet");
    expect(ref).toHaveBeenCalledWith(panel);
    act(() => field.focus());
    rerender(view(false));
    expect(screen.getByRole("button", { name: "共享" })).toHaveFocus();
    expect(panel).toHaveAttribute("aria-hidden", "true");
    rerender(view(true));
    expect(screen.getByRole("textbox")).toBe(field);
    expect(field).toHaveValue("南京");
    // DisclosurePanel merges its own ref on render. Only the live panel
    // should still own a consumer callback, even after repeated toggles.
    expect(ref.mock.calls.every(([node]) => node === panel)).toBe(true);
    expect(release).toHaveBeenCalledTimes(ref.mock.calls.length - 1);
    unmount();
    expect(release).toHaveBeenCalledTimes(ref.mock.calls.length);
  });
});

describe("Tabs", () => {
  it("keeps the list, slots, consumer render and ref cleanup when a strip is present", async () => {
    const user = userEvent.setup();
    const list = createRef<HTMLDivElement>();
    const dispose = vi.fn();
    const attach = vi.fn((node: HTMLDivElement | null) => node ? dispose : undefined);
    const select = vi.fn();
    const view = render(<Tabs.Root defaultSelectedKey="a" onSelectionChange={select}>
      <Tabs.ListContainer ref={attach} className="strip" render={attrs => <div {...attrs} data-testid="rail" />}>
        <Tabs.List aria-label="文档" ref={list}>
          <Tabs.Tab id="a">最近</Tabs.Tab>
          <Tabs.Tab id="b">收藏</Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
      <Tabs.Panel id="a">最近编辑</Tabs.Panel>
      <Tabs.Panel id="b">已收藏</Tabs.Panel>
    </Tabs.Root>);
    const rail = screen.getByTestId("rail");
    expect(attach).toHaveBeenCalledWith(rail);
    expect(rail).toHaveClass("strip");
    expect(list.current).toBe(screen.getByRole("tablist", { name: "文档" }));
    expect(list.current?.parentElement).toHaveAttribute("tabindex", "-1");
    await user.click(screen.getByRole("tab", { name: "收藏" }));
    expect(select).toHaveBeenCalledExactlyOnceWith("b");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("已收藏");
    expect(dispose).not.toHaveBeenCalled();
    view.unmount();
    expect(dispose).toHaveBeenCalledOnce();
    expect(list.current).toBeNull();
  });

  it("leaves a bare list directly under the tabs root", () => {
    const root = createRef<HTMLDivElement>();
    render(<Tabs ref={root}>
      <Tabs.List aria-label="文件夹"><Tabs.Tab id="all">全部</Tabs.Tab></Tabs.List>
      <Tabs.Panel id="all">所有文件</Tabs.Panel>
    </Tabs>);
    expect(screen.getByRole("tablist").parentElement).toBe(root.current);
  });
});

describe("Popover", () => {
  it("leaves the page scrollable through a non-modal exit", () => {
    const tree = (open: boolean) => <Popover isOpen={open}>
      <Button>打开</Button>
      <Popover.Content isNonModal isExiting={!open}>
        <Button>蓝色</Button>
      </Popover.Content>
    </Popover>;
    const view = render(tree(true));
    expect(document.documentElement.style.overflow).not.toBe("hidden");
    view.rerender(tree(false));
    expect(screen.getByRole("button", { name: "蓝色", hidden: true })).toBeInTheDocument();
    expect(document.documentElement.style.overflow).not.toBe("hidden");
  });

  it("retains focus through a reversed exit with fresh callback refs and shields custom clicks", async () => {
    const onClick = vi.fn();
    const surface = createRef<HTMLElement>();
    const tree = (open: boolean) => <Popover isOpen={open}>
      <Button>打开</Button>
      <Popover.Content isExiting={!open} ref={node => { surface.current = node; }} onClick={onClick}>
        <Popover.Dialog aria-label="强调色"><Button>蓝色</Button></Popover.Dialog>
      </Popover.Content>
    </Popover>;
    const view = render(tree(true));
    const button = screen.getByRole("button", { name: "蓝色" });
    act(() => button.focus());
    const shell = surface.current!;
    view.rerender(tree(false));
    await waitFor(() => expect(button).not.toHaveFocus());
    expect(surface.current).toBe(shell);
    expect(document.documentElement.style.overflow).toBe("hidden");
    fireEvent.click(shell);
    expect(onClick).not.toHaveBeenCalled();
    view.rerender(tree(true));
    await waitFor(() => expect(button).toHaveFocus());
    fireEvent.click(shell);
    expect(onClick).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(surface.current).toBeNull();
    expect(document.documentElement.style.overflow).not.toBe("hidden");
  });
});

describe("DialogPanel", () => {
  it("names the dialog, connects its description and forwards dismissal", async () => {
    const dismiss = vi.fn();
    const user = userEvent.setup();
    render(<DialogPanel open onOpenChange={dismiss} title="版面设置" description="只对本文生效" closeLabel="关闭设置">
      <Field label="名称" />
    </DialogPanel>);
    expect(screen.getByRole("dialog", { name: "版面设置" })).toHaveAccessibleDescription("只对本文生效");
    await user.click(screen.getByRole("button", { name: "关闭设置" }));
    expect(dismiss).toHaveBeenCalledWith(false);
  });
});

describe("Field", () => {
  it("names a field group and excludes its disabled controls from form submission", () => {
    const view = render(<form aria-label="文档"><FieldGroup legend="阅读排版" disabled>
      <Field label="标题" name="title" defaultValue="稿件" />
    </FieldGroup></form>);
    expect(screen.getByRole("group", { name: "阅读排版" })).toBeDisabled();
    const input = screen.getByRole("textbox", { name: "标题" });
    expect(input).toBeDisabled();
    const form = screen.getByRole("form") as HTMLFormElement;
    expect(new FormData(form).has("title")).toBe(false);
    view.rerender(<form aria-label="文档"><FieldGroup legend="阅读排版"><Field label="标题" name="title" defaultValue="稿件" /></FieldGroup></form>);
    expect(new FormData(form).get("title")).toBe("稿件");
  });
  it("connects the visible label, description, input ref and controlled value", async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLInputElement>();
    function Example() {
      const [value, setValue] = useState("");
      return <Field ref={ref} label="显示名称" description="其他成员看到的名字" name="displayName" value={value} onValueChange={setValue} />;
    }
    render(<Example />);
    const input = screen.getByRole("textbox", { name: "显示名称" });
    expect(input).toHaveAccessibleDescription("其他成员看到的名字");
    expect(ref.current).toBe(input);
    await user.type(input, "Ethen");
    expect(input).toHaveValue("Ethen");
  });

  it("retains native form names and excludes disabled fields", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="个人资料">
        <Field label="名称" name="name" defaultValue="Ethen" />
        <Field label="编号" name="id" defaultValue="private" isDisabled />
      </form>,
    );
    const name = screen.getByRole("textbox", { name: "名称" });
    await user.clear(name);
    await user.type(name, "Nova");
    const form = screen.getByRole("form", { name: "个人资料" }) as HTMLFormElement;
    expect(Object.fromEntries(new FormData(form))).toEqual({ name: "Nova" });
    expect(screen.getByRole("textbox", { name: "编号" })).toBeDisabled();
  });

  it("exposes a provided validation error and preserves required validation", () => {
    render(<Field label="邮箱" name="email" type="email" isRequired error="请输入有效邮箱" validationBehavior="aria" />);
    const input = screen.getByRole("textbox", { name: "邮箱" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAccessibleDescription("请输入有效邮箱");
  });

  it("leaves custom errors intact and keeps the same input when help and errors alternate", () => {
    const props = { label: "相册名称", description: "用于本地检索", defaultValue: "夏日校样" };
    const view = render(<Field {...props} />);
    const input = screen.getByRole("textbox", { name: "相册名称" });
    view.rerender(<Field {...props} error="名称已被使用" />);
    expect(input).toHaveAccessibleDescription("名称已被使用");
    expect(view.container.querySelector(".field-error svg")).toHaveAttribute("aria-hidden", "true");
    view.rerender(<Field {...props} error={<strong>名称过长</strong>} />);
    expect(input).toHaveAccessibleDescription("名称过长");
    expect(view.container.querySelector(".field-error svg")).toBeNull();
    view.rerender(<Field {...props} />);
    expect(input).toBe(screen.getByRole("textbox", { name: "相册名称" }));
    expect(input).toHaveAccessibleDescription("用于本地检索");
    expect(input).toHaveValue("夏日校样");
  });
});

describe("ToggleField", () => {
  it("has a labeled switch with help text and serializes its checked value", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="通知偏好">
        <ToggleField label="接收通知" description="仅提醒重要更新" name="notifications" value="enabled" />
      </form>,
    );
    const control = screen.getByRole("switch", { name: "接收通知" });
    expect(control).toHaveAccessibleDescription("仅提醒重要更新");
    expect(control).not.toBeChecked();
    await user.click(control);
    expect(control).toBeChecked();
    const form = screen.getByRole("form", { name: "通知偏好" }) as HTMLFormElement;
    expect(new FormData(form).get("notifications")).toBe("enabled");
    await user.keyboard(" ");
    expect(control).not.toBeChecked();
    expect(new FormData(form).has("notifications")).toBe(false);
  });

  it("does not change a disabled switch", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ToggleField label="自动更新" isSelected isDisabled onChange={onChange} />);
    const control = screen.getByRole("switch", { name: "自动更新" });
    expect(control).toBeDisabled();
    await user.click(control);
    expect(control).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("SelectField", () => {
  const items = [
    { id: "comfortable", label: "舒适", description: "更宽松的行距" },
    { id: "compact", label: "紧凑" },
    { id: "unavailable", label: "暂不可用", isDisabled: true },
  ];

  it("changes selection and submits the stable item id", async () => {
    const user = userEvent.setup();
    function Example() {
      const [value, setValue] = useState<string | null>("comfortable");
      return (
        <form aria-label="显示偏好">
          <SelectField label="显示密度" name="density" items={items} value={value} onValueChange={setValue} />
        </form>
      );
    }
    render(<Example />);
    const trigger = screen.getByRole("button", { name: /显示密度/ });
    await user.click(trigger);
    expect(await screen.findByRole("option", { name: "暂不可用" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "舒适" })).toHaveAccessibleDescription("更宽松的行距");
    await user.click(screen.getByRole("option", { name: "紧凑" }));
    const form = screen.getByRole("form", { name: "显示偏好" }) as HTMLFormElement;
    expect(new FormData(form).get("density")).toBe("compact");
    expect(trigger).toHaveTextContent("紧凑");
    // React Aria restores the opener on the frame after the list unmounts.
    await new Promise(requestAnimationFrame);
    expect(trigger).toHaveFocus();
  });

  it("keeps a disabled select closed", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<SelectField label="显示密度" items={items} value="comfortable" isDisabled onValueChange={onValueChange} />);
    const trigger = screen.getByRole("button", { name: /显示密度/ });
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keeps one visible field label when replacing the selected value with an error and back", async () => {
    const user = userEvent.setup();
    const props = { label: "显示密度", items, placeholder: "选择密度", description: "影响正文" };
    const view = render(<SelectField {...props} value="comfortable" />);
    const trigger = screen.getByRole("button", { name: /显示密度/ });
    expect(trigger).toHaveAccessibleDescription("影响正文");
    const label = screen.getByText("显示密度");
    const labelId = label.id;
    expect(labelId).toBeTruthy();

    view.rerender(<SelectField {...props} value={null} error="请选择密度" />);
    expect(trigger).toHaveAccessibleName(/选择密度.*显示密度/);
    expect(trigger).toHaveAccessibleDescription("请选择密度");
    expect(label).toHaveAttribute("id", labelId);
    await user.click(label);
    expect(trigger).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("listbox", { name: /显示密度/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "舒适" })).toHaveAccessibleDescription("更宽松的行距");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());

    view.rerender(<SelectField {...props} value="compact" />);
    expect(trigger).toHaveAccessibleName(/紧凑.*显示密度/);
    expect(trigger).toHaveAccessibleDescription("影响正文");
    expect(document.querySelectorAll(`[id="${labelId}"]`)).toHaveLength(1);
  });
});

describe("SearchInput and buttons", () => {
  it("clears a controlled search without submitting its surrounding form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event) => event.preventDefault());
    const ref = createRef<HTMLInputElement>();
    function Example() {
      const [value, setValue] = useState("组件");
      return <form onSubmit={onSubmit}><SearchInput ref={ref} value={value} onValueChange={setValue} /></form>;
    }
    render(<Example />);
    const input = screen.getByRole("searchbox", { name: "搜索" });
    expect(ref.current).toBe(input);
    await user.click(screen.getByRole("button", { name: "清除搜索" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not repeat an action while the exported button is pending or disabled", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { rerender } = render(<Button isPending onPress={onPress}>保存设置</Button>);
    const button = screen.getByRole("button", { name: "保存设置" });
    await user.click(button);
    act(() => button.focus());
    await user.keyboard("{Enter}");
    expect(onPress).not.toHaveBeenCalled();
    rerender(<Button isPending={false} isDisabled onPress={onPress}>保存设置</Button>);
    expect(button).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(onPress).not.toHaveBeenCalled();
  });

  it("triggers an ordinary exported button", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<Button onPress={onPress}>正常按钮</Button>);
    await user.click(screen.getByRole("button", { name: "正常按钮" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("restores pointer actions after a pending save completes", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { rerender } = render(<Button isPending={false} onPress={onPress}>提交</Button>);
    await user.click(screen.getByRole("button", { name: "提交" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(<Button isPending onPress={onPress}>提交</Button>);
    await user.click(screen.getByRole("button", { name: "提交" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(<Button isPending={false} onPress={onPress}>提交</Button>);
    await user.click(screen.getByRole("button", { name: "提交" }));
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("skips a disabled button in keyboard navigation and restores it when enabled", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { rerender } = render(<><Button isDisabled onPress={onPress}>操作</Button><button>继续</button></>);
    await user.tab();
    expect(screen.getByRole("button", { name: "继续" })).toHaveFocus();
    // Repro to keep in mind when changing the test environment:
    // user.click(disabled) -> rerender(enabled) -> user.click(enabled) loses the
    // first press in an unstyled jsdom document. HeroUI's real disabled/pending
    // CSS uses pointer-events:none, so that initial pointerdown cannot reach it.
    // Verify pointer transitions in the styled browser; do not patch the primitive
    // to compensate for a pointer sequence that css:false alone makes possible.
    rerender(<><Button isDisabled={false} onPress={onPress}>操作</Button><button>继续</button></>);
    await user.click(screen.getByRole("button", { name: "操作" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("restores keyboard actions after Enter during a pending save", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { rerender } = render(<Button isPending onPress={onPress}>键盘操作</Button>);
    await user.click(screen.getByRole("button", { name: "键盘操作" }));
    await user.keyboard("{Enter}");
    expect(onPress).not.toHaveBeenCalled();
    rerender(<Button isPending={false} onPress={onPress}>键盘操作</Button>);
    await user.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("display compositions", () => {
  it("names a panel and connects a setting row's text to a composed control", () => {
    render(
      <Panel title="自动化" description="任务运行偏好">
        <SettingRow title="自动同步" description="联网后同步更改">
          {({ labelId, descriptionId }) => (
            <Switch aria-labelledby={labelId} aria-describedby={descriptionId}>
              <Switch.Content><Switch.Control><Switch.Thumb /></Switch.Control></Switch.Content>
            </Switch>
          )}
        </SettingRow>
      </Panel>,
    );
    expect(screen.getByRole("region", { name: "自动化" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "自动同步" })).toHaveAccessibleDescription("联网后同步更改");
  });

  it("keeps status text visible and gives errors appropriate announcement semantics", () => {
    render(<><StatusBadge tone="success">已同步</StatusBadge><Notice tone="danger" title="保存失败">请重试</Notice></>);
    expect(screen.getByText("已同步")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("保存失败");
    expect(screen.getByRole("alert")).toHaveTextContent("请重试");
  });
});
