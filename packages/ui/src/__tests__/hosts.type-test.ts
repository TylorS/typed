import { Schema, type Scope, type Effect, type Context } from "effect";
import type { RefSubject } from "@typed/fx";
import type { Fx } from "@typed/fx/Fx";
import type { Navigation, NavigationError } from "@typed/navigation";
import { html, type RenderEvent, type RenderTemplate, type Renderable } from "@typed/template";
import { expectTypeOf } from "vitest";
import * as UI from "../index.js";
import * as Form from "../Form.js";

type Rendered<E = never, R = never> = Fx<RenderEvent, E, Scope.Scope | RenderTemplate | R>;
type Stateful = Rendered<Schema.SchemaError>;

// Passing the merged props through html makes ref, event and attribute channels observable.
function host<Props, Content>(props: Props, content: Content) {
  return html`<div ...${props}>${content}</div>`;
}

const content = "Contents";
const label = "Label";
const id = "item";
const value = "value";
const rowId = "row";
const columnIndex = 0;

expectTypeOf(UI.Alert.Alert({ content }, host)).toEqualTypeOf<Rendered>();

expectTypeOf(UI.Button.Button({ content }, host)).toEqualTypeOf<Rendered>();

declare const carousel: Effect.Success<ReturnType<typeof UI.Carousel.makeState>>;
expectTypeOf(UI.Carousel.Root({ state: carousel, content, label }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Carousel.Slide({ state: carousel, id, label, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Carousel.Previous({ state: carousel, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Carousel.Next({ state: carousel, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Carousel.RotationControl({ state: carousel, content }, host),
).toEqualTypeOf<Stateful>();

declare const checkbox: Effect.Success<ReturnType<typeof UI.Checkbox.makeState>>;
expectTypeOf(UI.Checkbox.Input({ state: checkbox }, host)).toEqualTypeOf<Stateful>();

declare const combobox: Effect.Success<ReturnType<typeof UI.Combobox.makeState>>;
expectTypeOf(UI.Combobox.Input({ state: combobox }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Combobox.Popover({ state: combobox, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Combobox.Item({ state: combobox, id, value, content }, host),
).toEqualTypeOf<Stateful>();

declare const dialog: Effect.Success<ReturnType<typeof UI.Dialog.makeState>>;
expectTypeOf(UI.Dialog.Trigger({ state: dialog, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Dialog.Content({ state: dialog, label, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Dialog.Close({ state: dialog, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Dialog.RequestClose({ state: dialog, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Dialog.Heading({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(UI.Dialog.Description({ content }, host)).toEqualTypeOf<Rendered>();

declare const disclosure: Effect.Success<ReturnType<typeof UI.Disclosure.makeState>>;
expectTypeOf(UI.Disclosure.Button({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(UI.Disclosure.Content({ state: disclosure, content }, host)).toEqualTypeOf<Stateful>();

expectTypeOf(UI.Focusable.Focusable({ content }, host)).toEqualTypeOf<Rendered>();

declare const grid: Effect.Success<ReturnType<typeof UI.Grid.makeState>>;
expectTypeOf(UI.Grid.Root({ state: grid, label, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Grid.Row({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(
  UI.Grid.Cell({ state: grid, id, rowId, columnIndex, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Grid.ColumnHeader({ state: grid, id, rowId, columnIndex, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Grid.RowHeader({ state: grid, id, rowId, columnIndex, content }, host),
).toEqualTypeOf<Stateful>();

expectTypeOf(UI.Group.Group({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(UI.Group.Label({ content }, host)).toEqualTypeOf<Rendered>();

expectTypeOf(UI.Heading.Heading({ content }, host)).toEqualTypeOf<Rendered>();

declare const hovercard: Effect.Success<ReturnType<typeof UI.Hovercard.makeState>>;
expectTypeOf(UI.Hovercard.Anchor({ state: hovercard, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Hovercard.Content({ state: hovercard, label, content }, host),
).toEqualTypeOf<Stateful>();

expectTypeOf(UI.Link({ href: "/", content }, host)).toEqualTypeOf<
  Rendered<NavigationError, Navigation>
>();

declare const listbox: Effect.Success<ReturnType<typeof UI.Listbox.makeState>>;
expectTypeOf(UI.Listbox.Root({ state: listbox, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Listbox.Option({ state: listbox, id, value, content }, host),
).toEqualTypeOf<Stateful>();

declare const menu: Effect.Success<ReturnType<typeof UI.Menu.makeState>>;
expectTypeOf(UI.Menu.Trigger({ state: menu, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Menu.Content({ state: menu, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Menu.Item({ state: menu, id, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Menu.SubmenuTrigger({ state: menu, submenu: menu, id, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Menu.CheckboxItem({ state: menu, id, checked: false, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Menu.RadioItem({ state: menu, id, checked: false, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Menu.Group({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(UI.Menu.Separator({}, host)).toEqualTypeOf<Rendered>();

declare const menubar: Effect.Success<ReturnType<typeof UI.Menubar.makeState>>;
expectTypeOf(UI.Menubar.Root({ state: menubar, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Menubar.Item({ state: menubar, id, content }, host)).toEqualTypeOf<Stateful>();

declare const meter: Effect.Success<ReturnType<typeof UI.Meter.makeState>>;
expectTypeOf(UI.Meter.Meter({ state: meter }, host)).toEqualTypeOf<Stateful>();

declare const popover: Effect.Success<ReturnType<typeof UI.Popover.makeState>>;
expectTypeOf(UI.Popover.Trigger({ state: popover, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Popover.Content({ state: popover, content }, host)).toEqualTypeOf<Stateful>();

declare const radioGroup: Effect.Success<ReturnType<typeof UI.RadioGroup.makeState>>;
expectTypeOf(UI.RadioGroup.Root({ state: radioGroup, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.RadioGroup.Item({ state: radioGroup, id, value }, host)).toEqualTypeOf<Stateful>();

expectTypeOf(UI.Role.Role({ content, role: "group" }, host)).toEqualTypeOf<Rendered>();

declare const select: Effect.Success<ReturnType<typeof UI.Select.makeState>>;
expectTypeOf(UI.Select.Trigger({ state: select, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Select.Content({ state: select, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Select.Option({ state: select, id, value, content }, host),
).toEqualTypeOf<Stateful>();

expectTypeOf(UI.Separator.Separator({}, host)).toEqualTypeOf<Rendered>();

declare const slider: Effect.Success<ReturnType<typeof UI.Slider.makeState>>;
expectTypeOf(UI.Slider.Slider({ state: slider }, host)).toEqualTypeOf<Stateful>();

declare const spinButton: Effect.Success<ReturnType<typeof UI.SpinButton.makeState>>;
expectTypeOf(UI.SpinButton.SpinButton({ state: spinButton }, host)).toEqualTypeOf<Stateful>();

declare const switchState: Effect.Success<ReturnType<typeof UI.Switch.makeState>>;
expectTypeOf(UI.Switch.Switch({ state: switchState, content }, host)).toEqualTypeOf<Stateful>();

declare const tabs: Effect.Success<ReturnType<typeof UI.Tabs.makeState>>;
expectTypeOf(UI.Tabs.List({ state: tabs, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Tabs.Tab({ state: tabs, id, panelId: "panel", content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Tabs.Panel({ state: tabs, id, tabId: "tab", content }, host),
).toEqualTypeOf<Stateful>();

declare const toolbar: Effect.Success<ReturnType<typeof UI.Toolbar.makeState>>;
expectTypeOf(UI.Toolbar.Root({ state: toolbar, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Toolbar.Item({ state: toolbar, id, content }, host)).toEqualTypeOf<Stateful>();

declare const tooltip: Effect.Success<ReturnType<typeof UI.Tooltip.makeState>>;
expectTypeOf(UI.Tooltip.Anchor({ state: tooltip, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Tooltip.Content({ state: tooltip, content }, host)).toEqualTypeOf<Stateful>();

declare const tree: Effect.Success<ReturnType<typeof UI.Tree.makeState>>;
expectTypeOf(UI.Tree.Root({ state: tree, label, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.Tree.Item({ state: tree, id, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.Tree.Group({ state: tree, parentId: "parent", content }, host),
).toEqualTypeOf<Stateful>();

declare const treeGrid: Effect.Success<ReturnType<typeof UI.TreeGrid.makeState>>;
expectTypeOf(UI.TreeGrid.Root({ state: treeGrid, label, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(UI.TreeGrid.Row({ state: treeGrid, rowId, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.TreeGrid.Cell({ state: treeGrid, id, rowId, columnIndex, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  UI.TreeGrid.Group({ state: treeGrid, parentId: "parent", content }, host),
).toEqualTypeOf<Stateful>();

expectTypeOf(UI.VisuallyHidden.VisuallyHidden({ content }, host)).toEqualTypeOf<Rendered>();

declare const windowSplitter: Effect.Success<ReturnType<typeof UI.WindowSplitter.makeState>>;
expectTypeOf(
  UI.WindowSplitter.WindowSplitter(
    { state: windowSplitter, primaryPaneId: "pane" },
    (props) => html`<div ...${props}></div>`,
  ),
).toEqualTypeOf<Stateful>();

const mask = Form.mask(Form.slot("area", Schema.FiniteFromString, { length: 3 }));
const bound = Form.make(
  Schema.Struct({
    text: Schema.String,
    count: Schema.FiniteFromString,
    date: Schema.DateFromString,
    accepted: Schema.Boolean,
    tags: Schema.Array(Schema.String),
    phone: mask,
  }),
);
declare const form: Effect.Success<ReturnType<typeof bound.state>>;
type Bound = Rendered<Schema.SchemaError, Context.Service.Identifier<typeof Form.CurrentForm>>;

expectTypeOf(Form.TextInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.SearchInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.EmailInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.UrlInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.TelInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.PasswordInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.HiddenInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.ColorInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.TimeInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  Form.DateTimeLocalInput({ state: form, name: "text" }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(Form.MonthInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.WeekInput({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.NumberInput({ state: form, name: "count" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.RangeInput({ state: form, name: "count" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.DateInput({ state: form, name: "date" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(
  Form.MaskedInput({ state: form, name: "phone", mask }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Checkbox({ state: form, name: "accepted" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Select({ state: form, name: "text", content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Label({ for: id, content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(Form.Description({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(Form.Error({ state: form, name: "text" }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Submit({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(Form.Reset({ state: form, content }, host)).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Group({ content }, host)).toEqualTypeOf<Rendered>();
expectTypeOf(
  Form.Push({ state: form, name: "tags", value, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(
  Form.Remove({ state: form, name: "tags", index: 0, content }, host),
).toEqualTypeOf<Stateful>();
expectTypeOf(Form.Form({ state: form, content }, host)).toEqualTypeOf<Stateful>();

expectTypeOf(bound.TextInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.SearchInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.EmailInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.UrlInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.TelInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.PasswordInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.HiddenInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.ColorInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.TimeInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.DateTimeLocalInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.MonthInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.WeekInput({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.NumberInput({ name: "count" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.RangeInput({ name: "count" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.DateInput({ name: "date" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.MaskedInput({ name: "phone" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Checkbox({ name: "accepted" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Select({ name: "text", content }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Error({ name: "text" }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Reset({ content }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Push({ name: "tags", value, content }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Remove({ name: "tags", index: 0, content }, host)).toEqualTypeOf<Bound>();
expectTypeOf(bound.Root({ form, content }, host)).toEqualTypeOf<Stateful>();

declare const submit: Effect.Effect<void, "submit-error", "submit-service">;
expectTypeOf(bound.Root({ form, content, onValidSubmit: () => submit }, host)).toEqualTypeOf<
  Rendered<Schema.SchemaError | "submit-error", "submit-service">
>();
expectTypeOf(Form.Form({ state: form, content, onValidSubmit: () => submit }, host)).toEqualTypeOf<
  Rendered<Schema.SchemaError | "submit-error", "submit-service">
>();

declare const hostOutput: Effect.Effect<RenderEvent, "host-error", "host-service">;
expectTypeOf(UI.Link({ href: "/", content }, () => hostOutput)).toEqualTypeOf<
  Rendered<NavigationError | "host-error", Navigation | "host-service">
>();
declare const ref: (element: HTMLDivElement) => Effect.Effect<void, "ref-error", "ref-service">;
expectTypeOf(
  UI.WindowSplitter.WindowSplitter({ state: windowSplitter, primaryPaneId: "pane", ref }, host),
).toEqualTypeOf<Rendered<Schema.SchemaError | "ref-error", "ref-service">>();

declare const ownedTabs: RefSubject.RefSubject<UI.Tabs.State, "read", "layout">;
declare const plainTabs: RefSubject.RefSubject<UI.Tabs.State>;
expectTypeOf(UI.Tabs.List({ state: ownedTabs, content }, host)).toEqualTypeOf<
  Rendered<"read", "layout">
>();
expectTypeOf(
  UI.Tabs.Tab({ state: plainTabs, id, panelId: "body", content }, host),
).toEqualTypeOf<Rendered>();
expectTypeOf(UI.Tabs.Panel({ state: ownedTabs, id, tabId: "item", content }, host)).toEqualTypeOf<
  Rendered<"read", "layout">
>();
declare const child: Effect.Effect<string, "child", "children">;
declare const click: Effect.Effect<void, "click", "events">;
declare const hosted: Effect.Effect<RenderEvent, "host", "hosts">;
const custom = UI.Tabs.Tab(
  { state: ownedTabs, id, panelId: "body", content: child, onclick: click },
  (props, children) => {
    expectTypeOf(children).toEqualTypeOf<typeof child>();
    expectTypeOf(props["aria-selected"]).toEqualTypeOf<
      RefSubject.Computed<boolean, "read", "layout">
    >();
    expectTypeOf<Renderable.Error<typeof props.onclick>>().toEqualTypeOf<"click" | "read">();
    return hosted;
  },
);
expectTypeOf(custom).toEqualTypeOf<
  Rendered<"read" | "child" | "click" | "host", "layout" | "children" | "events" | "hosts">
>();

declare const externalCollection: RefSubject.RefSubject<
  UI.Collection.State<string>,
  "registration",
  "registry"
>;
declare const externalCombobox: RefSubject.RefSubject<UI.Combobox.State, "edit", "model">;
// @ts-expect-error The registered item's value must match the collection.
UI.Collection.ref(externalCollection, { id, value: 42 });
UI.Combobox.Input({ state: externalCombobox, collection: externalCollection }, (props) => {
  expectTypeOf<Renderable.Error<typeof props.onfocus>>().toEqualTypeOf<"edit" | "registration">();
  expectTypeOf<Renderable.Services<typeof props.onfocus>>().toEqualTypeOf<"model" | "registry">();
  return hosted;
});
expectTypeOf(
  UI.Tabs.List({ state: ownedTabs, collection: externalCollection, content }, host),
).toEqualTypeOf<Rendered<"read" | "registration", "layout" | "registry">>();
expectTypeOf(
  UI.Tabs.Tab(
    { state: ownedTabs, collection: externalCollection, content, id, panelId: "body" },
    host,
  ),
).toEqualTypeOf<Rendered<"read" | "registration", "layout" | "registry">>();

declare const externalSplitter: RefSubject.RefSubject<UI.WindowSplitter.State, "resize", "layout">;
expectTypeOf(
  UI.WindowSplitter.WindowSplitter({ state: externalSplitter, primaryPaneId: "pane", ref }, host),
).toEqualTypeOf<Rendered<"resize" | "ref-error", "layout" | "ref-service">>();
declare const externalForm: Form.FormState<{ name: string }, "edit", "profile">;
// @ts-expect-error The field type comes from the supplied state.
void Form.setValue(externalForm, "name", 42);
expectTypeOf(Form.TextInput({ state: externalForm, name: "name" }, host)).toEqualTypeOf<
  Rendered<"edit" | Schema.SchemaError, "profile">
>();
declare const externalMenu: RefSubject.RefSubject<UI.Menu.State, "menu", "popup">;
expectTypeOf(
  UI.Menu.SubmenuTrigger({ state: menu, submenu: externalMenu, id, content }, host),
).toEqualTypeOf<Rendered<Schema.SchemaError | "menu", "popup">>();

UI.Tabs.List({ state: ownedTabs, collection: externalCollection, content }, (props) => {
  expectTypeOf<Renderable.Error<typeof props.onkeydown>>().toEqualTypeOf<"read" | "registration">();
  expectTypeOf<Renderable.Services<typeof props.onkeydown>>().toEqualTypeOf<
    "layout" | "registry"
  >();
  return hosted;
});
