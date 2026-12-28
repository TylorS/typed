import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import * as Schema from "effect/Schema";
import { Fx, RefSubject } from "@typed/fx";
import { EventHandler, html, liftRenderableToFx, type Renderable } from "@typed/template";
import { hydrationRef, type WithHydration } from "./Dom/State.js";
import * as Dom from "./Dom.js";
import * as Pointer from "./Pointer.js";
import type { HostComponent, HostResult, EffectInput } from "./Dom/Types.js";

/** Visual orientation of the separator between panes.
 * @remarks
 * A vertical separator adjusts with Left/Right; a horizontal separator adjusts
 * with Up/Down, matching the axis perpendicular to the dividing line.
 * @since 1.0.0
 * @category Resize axis
 */
export type Orientation = "horizontal" | "vertical";

/** Current value and keyboard policy for a window splitter.
 * @remarks
 * All range and collapse information remains renderer-independent and directly
 * testable.
 * Plain state retains no resources; its hydrated RefSubject is Scope-owned.
 * @since 1.0.0
 * @category Pane sizing state
 */
export interface State {
  /** Current pane size value.
   * @remarks
   * It drives `aria-valuenow` and keyboard adjustments.
   * @since 1.0.0
   * @category Current value
   */
  readonly value: number;
  /** Restore value used by `toggleCollapsed`.
   * @remarks
   * It starts at the initial clamped value. `toggleCollapsed` overwrites it only
   * when collapsing from a non-minimum value, then reads it when restoring.
   * Ordinary `setValue` and `adjust` calls do not update it.
   * @since 1.0.0
   * @category Collapse and restore
   */
  readonly previousValue: number;
  /** Inclusive minimum pane value.
   * @remarks
   * Updates clamp to this bound and Home jumps to it.
   * @since 1.0.0
   * @category Range constraints
   */
  readonly min: number;
  /** Inclusive maximum pane value.
   * @remarks
   * Updates clamp to this bound and End jumps to it.
   * @since 1.0.0
   * @category Range constraints
   */
  readonly max: number;
  /** Keyboard adjustment increment.
   * @remarks
   * Arrow keys require a deterministic application-defined change size. The
   * state constructor does not enforce positivity; callers must provide a
   * positive value for conventional keyboard direction.
   * @since 1.0.0
   * @category Keyboard adjustment
   */
  readonly step: number;
  /** Separator orientation and keyboard axis.
   * @remarks
   * The value drives both `aria-orientation` and valid arrow keys.
   * @since 1.0.0
   * @category Keyboard navigation
   */
  readonly orientation: Orientation;
}

/** Initial splitter range and keyboard configuration.
 * @remarks
 * Defaults give the widget a complete deterministic state before rendering.
 * Callers remain responsible for `min <= max` and `step > 0`.
 * @since 1.0.0
 * @category Pane sizing state
 */
export interface InitialState {
  /** Initial pane size, clamped to min/max.
   * @remarks
   * Invalid out-of-range starts become a valid accessible value.
   * @since 1.0.0
   * @category Current value
   */
  readonly value: number;
  /** Minimum value, defaulting to zero.
   * @remarks
   * It defines the collapsed boundary and Home result. Callers must ensure it is
   * less than or equal to `max`; neither the schema nor constructor compares them.
   * @since 1.0.0
   * @category Range constraints
   */
  readonly min?: number;
  /** Maximum value, defaulting to one hundred.
   * @remarks
   * It defines the upper keyboard and ARIA bound. Callers must ensure it is
   * greater than or equal to `min`; neither the schema nor constructor compares them.
   * @since 1.0.0
   * @category Range constraints
   */
  readonly max?: number;
  /** Arrow-key increment, defaulting to ten.
   * @remarks
   * The widget needs an explicit adjustment granularity. Callers must provide a
   * positive value; `Schema.Finite` rejects infinities and NaN but accepts zero
   * and negative numbers.
   * @since 1.0.0
   * @category Keyboard adjustment
   */
  readonly step?: number;
  /** Separator orientation, defaulting to vertical.
   * @remarks
   * Orientation determines ARIA output and arrow-key mapping.
   * @since 1.0.0
   * @category Keyboard navigation
   */
  readonly orientation?: Orientation;
}

/** Schema for the structural splitter hydration state.
 * @remarks
 * It validates finite numeric fields and the orientation union. It does not
 * enforce `min <= max`, a positive `step`, or any relationship among fields;
 * callers must satisfy those semantic preconditions.
 * @since 1.0.0
 * @category Pane sizing state
 */
export const StateSchema = Schema.Struct({
  value: Schema.Finite,
  previousValue: Schema.Finite,
  min: Schema.Finite,
  max: Schema.Finite,
  step: Schema.Finite,
  orientation: Schema.Literals(["horizontal", "vertical"]),
});

/** Creates hydrated splitter state and clamps the initial value.
 * @remarks
 * Pane sizing behavior can be composed and tested without mounting a separator.
 * Callers must supply `min <= max` and `step > 0`; the constructor defaults
 * omitted bounds/step but does not validate those relationships.
 * The calling Effect Scope owns the returned RefSubject.
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as WindowSplitter from "@typed/ui/WindowSplitter"
 *
 * const program = Effect.gen(function* () {
 *   return yield* WindowSplitter.makeState({ value: 320, min: 180, max: 640 })
 * })
 * ```
 * @since 1.0.0
 * @category Pane sizing state
 */
export function makeState(initial: InitialState) {
  const min = initial.min ?? 0;
  const max = initial.max ?? 100;
  const value = clamp(initial.value, min, max);
  return RefSubject.hydrate(StateSchema, {
    value,
    previousValue: value,
    min,
    max,
    step: initial.step ?? 10,
    orientation: initial.orientation ?? "vertical",
  });
}

/** Sets and clamps the current splitter value.
 * @remarks
 * All callers share one transition bounded by the state's `min` and `max`.
 * Correct range ordering remains a caller precondition. This operation does not
 * change `previousValue`.
 * The Effect uses the existing RefSubject lifetime and acquires no resource.
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as WindowSplitter from "@typed/ui/WindowSplitter"
 *
 * const program = Effect.gen(function* () {
 *   const state = yield* WindowSplitter.makeState({ value: 320 })
 *   yield* WindowSplitter.setValue(state, 400)
 * })
 * ```
 * @since 1.0.0
 * @category Bounded resizing
 */
export function setValue<T extends RefSubject.Any<State>>(state: T, value: number) {
  return RefSubject.update(state, (current) => ({
    ...current,
    value: clamp(value, current.min, current.max),
  }));
}

/** Adds a delta and clamps the resulting splitter value.
 * @remarks
 * Arrow-key behavior can be tested independently of DOM events. Correct range
 * ordering remains a caller precondition, and this operation does not change
 * `previousValue`.
 * The Effect uses the existing RefSubject lifetime and acquires no resource.
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as WindowSplitter from "@typed/ui/WindowSplitter"
 *
 * const program = Effect.gen(function* () {
 *   const state = yield* WindowSplitter.makeState({ value: 320, step: 24 })
 *   yield* WindowSplitter.adjust(state, 24)
 * })
 * ```
 * @since 1.0.0
 * @category Bounded resizing
 */
export function adjust<T extends RefSubject.Any<State>>(state: T, delta: number) {
  return RefSubject.update(state, (current) => ({
    ...current,
    value: clamp(current.value + delta, current.min, current.max),
  }));
}

/** Collapses to min or restores the recorded collapse value.
 * @remarks
 * When the current value is not `min`, the operation records that exact value in
 * `previousValue` and collapses. At `min`, it restores the stored value after
 * clamping it to the current range. Other updates do not maintain a history.
 * The Effect updates existing state atomically and acquires no resource.
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as WindowSplitter from "@typed/ui/WindowSplitter"
 *
 * const program = Effect.gen(function* () {
 *   const state = yield* WindowSplitter.makeState({ value: 320 })
 *   yield* WindowSplitter.toggleCollapsed(state)
 * })
 * ```
 * @since 1.0.0
 * @category Collapse and restore
 */
export function toggleCollapsed<T extends RefSubject.Any<State>>(state: T) {
  return RefSubject.update(state, (current) =>
    current.value === current.min
      ? { ...current, value: clamp(current.previousValue, current.min, current.max) }
      : { ...current, previousValue: current.value, value: current.min },
  );
}

/** Options for the focusable ARIA window splitter.
 * @remarks
 * The model connects renderer-independent sizing to its controlled pane and
 * accessible range metadata. Its state must already satisfy `min <= max` and a
 * positive `step`; the component does not repair invalid state.
 * Options are inert; rendering owns subscriptions/listeners by Scope.
 * @since 1.0.0
 * @category Resize separator
 */
export interface WindowSplitterOptions extends Dom.HostOptions<HTMLDivElement> {
  /** Writable sizing state.
   * @remarks
   * One source drives keyboard updates and every ARIA range attribute.
   * The splitter borrows state; its original Scope owns it.
   * @since 1.0.0
   * @category State connection
   */
  readonly state: RefSubject.Any<State>;
  /** Id of the pane controlled by the splitter.
   * @remarks
   * `aria-controls` makes the resizing relationship explicit.
   * Dynamic values follow the component Scope.
   * @since 1.0.0
   * @category Identity and relationships
   */
  readonly primaryPaneId: Renderable.Any<string | null | undefined>;
  /** Accessible name when no external label is supplied.
   * @remarks
   * A focusable separator needs a discoverable purpose.
   * Dynamic values follow the component Scope.
   * @since 1.0.0
   * @category Accessible naming
   */
  readonly label?: Renderable.Any<string | null | undefined>;
  /** Human-readable value text supplementing the number.
   * @remarks
   * Pane sizes such as percentages or labels may be clearer than raw values.
   * Dynamic values follow the component Scope.
   * @since 1.0.0
   * @category Accessible value text
   */
  readonly valueText?: Renderable.Any<string | null | undefined>;
  /** State-value units represented by one CSS pixel of pointer movement.
   * @remarks
   * By default, the usable parent width (vertical separator) or height
   * (horizontal separator), minus the separator thickness, represents 100
   * units. This matches percentage pane sizes. Set `1` for CSS-pixel values.
   * Positive axis-aligned CSS scaling is accounted for; pointer coordinates
   * are converted from viewport pixels to the parent's CSS-pixel scale.
   * Supply a positive finite number when using another unit system.
   * Keyboard step and min/max remain independent of pointer resolution.
   * @since 1.0.0
   * @category Pointer resizing
   */
  readonly valuePerPixel?: number;
  /** Whether keyboard and pointer adjustments are disabled.
   * @remarks
   * ARIA disabled state and handler behavior must agree.
   * Dynamic values follow the component Scope.
   * @since 1.0.0
   * @category Availability
   */
  readonly disabled?: Renderable.Any<boolean | null | undefined>;
  /** Tab order for a separator, including multiple handles for one shared divider. */
  readonly tabIndex?: Renderable.Any<number>;
  /** Preview each changed value produced by a user interaction. */
  readonly onValueChange?: (value: number) => EffectInput;
  /** Commit on pointer release, matching key release, or keyboard focus loss. */
  readonly onCommit?: (value: number) => EffectInput;
  /** Discard the preview. Receives the value at the start of the interaction. */
  readonly onCancel?: (value: number) => EffectInput;
}

type HostOptions<O> = Omit<O, "onValueChange" | "onCommit" | "onCancel">;

function resizeOrigin(
  { element, event }: Pointer.Input<HTMLDivElement>,
  options: WindowSplitterOptions,
) {
  if (element.getAttribute("aria-disabled") === "true") return;
  // The visible ARIA snapshot starts the native gesture without yielding to
  // state acquisition before preventDefault and pointer capture.
  const valueAttribute = element.getAttribute("aria-valuenow");
  const value = Number(valueAttribute);
  const orientation = element.getAttribute("aria-orientation");
  if (valueAttribute === null || !Number.isFinite(value)) return;
  const parent = element.parentElement;
  if (parent === null) return;
  const vertical = orientation === "vertical";
  const parentRect = parent.getBoundingClientRect();
  const separatorRect = element.getBoundingClientRect();
  // Pointer coordinates and DOMRects use viewport pixels. Convert the
  // parent's client extent to that same unit, excluding its border/scrollbar.
  const axisScale = vertical
    ? parentRect.width / parent.offsetWidth
    : parentRect.height / parent.offsetHeight;
  if (!Number.isFinite(axisScale) || axisScale <= 0) return;
  const extent = vertical
    ? parent.clientWidth * axisScale - separatorRect.width
    : parent.clientHeight * axisScale - separatorRect.height;
  const scale =
    options.valuePerPixel === undefined ? 100 / extent : options.valuePerPixel / axisScale;
  if (!Number.isFinite(scale) || scale <= 0) return;
  event.preventDefault();
  element.focus();
  return { value, vertical, scale, coordinate: vertical ? event.clientX : event.clientY };
}

function pointerStyle<const Options extends WindowSplitterOptions>(options: Options) {
  const style: Fx.Fx<
    string | Partial<CSSStyleDeclaration>,
    Renderable.Error<Options>,
    Renderable.Services<Options>
  > = liftRenderableToFx<Renderable.Error<Options>, Renderable.Services<Options>>(
    options.props?.style,
  ).pipe(
    Fx.map(
      (
        style: string | Partial<CSSStyleDeclaration> | null | undefined,
      ): string | Partial<CSSStyleDeclaration> => {
        if (typeof style === "string") return `${style};touch-action:none;`;
        if (typeof style?.cssText === "string") return `${style.cssText};touch-action:none;`;
        return { ...style, touchAction: "none" };
      },
    ),
  );
  return style;
}

type WindowSplitterInternalProps<
  Options extends WindowSplitterOptions,
  E = Effect.Error<Options["state"]>,
  R = Effect.Services<Options["state"]>,
> = {
  readonly role: "separator";
  readonly style: Fx.Fx<
    string | Partial<CSSStyleDeclaration>,
    Renderable.Error<Options>,
    Renderable.Services<Options>
  >;
  readonly tabindex: Dom.NonNullish<Dom.Property<HostOptions<Options>, "tabIndex">> | 0;
  readonly "aria-orientation": RefSubject.Computed<Orientation, E, R>;
  readonly "aria-valuenow": RefSubject.Computed<number, E, R>;
  readonly "aria-valuemin": RefSubject.Computed<number, E, R>;
  readonly "aria-valuemax": RefSubject.Computed<number, E, R>;
  readonly "aria-controls":
    | Dom.NonNullish<Dom.Property<HostOptions<Options>, "primaryPaneId">>
    | undefined;
  readonly "aria-label": Dom.NonNullish<Dom.Property<HostOptions<Options>, "label">> | undefined;
  readonly "aria-valuetext":
    | Dom.NonNullish<Dom.Property<HostOptions<Options>, "valueText">>
    | undefined;
  readonly "aria-disabled": Dom.NonNullish<Dom.Property<HostOptions<Options>, "disabled">> | false;
  readonly onkeydown: EventHandler.EventHandler<
    KeyboardEvent,
    Renderable.Error<Options>,
    Renderable.Services<Options>
  >;
  readonly onkeyup: EventHandler.EventHandler<
    KeyboardEvent,
    Renderable.Error<Options>,
    Renderable.Services<Options>
  >;
  readonly onblur: EventHandler.EventHandler<
    FocusEvent,
    Renderable.Error<Options>,
    Renderable.Services<Options>
  >;
  readonly ref: WithHydration<
    Options["state"],
    (element: HTMLDivElement) => Effect.Effect<void, never, Scope.Scope>
  >;
} & Omit<
  Pointer.DragProps<HTMLDivElement, Renderable.Error<Options>, Renderable.Services<Options>>,
  "ref" | "onkeydown"
>;

/** Renders a focusable ARIA separator for resizing a pane.
 * @remarks
 * The component exposes native DOM focus/events and the ARIA window-splitter
 * range contract: arrows adjust by step, Home/End reach bounds, and Enter
 * collapses/restores. Pointer dragging adjusts the same clamped state, using
 * percentage-of-parent movement by default or the supplied `valuePerPixel`.
 * Native pointer capture keeps movement attached outside the separator;
 * release, cancellation, lost capture, and Scope teardown end the drag.
 * The host composes caller styles with `touch-action: none` so touch gestures
 * remain resize interactions. The caller binds state to actual pane layout. Disabled state
 * leaves keyboard and pointer activation inert. Escape restores the starting
 * value. Native pointer cancellation retains the live size. Both notify
 * `onCancel` with the original size. Enter commits its toggle immediately.
 * Running the returned Fx owns real key listeners, reactive ARIA attributes,
 * and the composed ref in its Effect Scope. A custom host must preserve role,
 * tab index, range/relationship attributes, handler, and the composed ref.
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as WindowSplitter from "@typed/ui/WindowSplitter"
 *
 * const program = Effect.gen(function* () {
 *   const state = yield* WindowSplitter.makeState({ value: 320, min: 180, max: 640 })
 *   return WindowSplitter.WindowSplitter({ state, primaryPaneId: "navigation" })
 * })
 * ```
 * @since 1.0.0
 * @category Resize separator
 */
export function WindowSplitter<
  const Options extends WindowSplitterOptions,
  const Host extends HostResult = never,
>(
  options: Options,
  host?: Dom.HostOverride<
    Dom.RenderHostProps<HostOptions<Options>, WindowSplitterInternalProps<Options>>,
    "",
    Host
  >,
) {
  const { onValueChange, onCommit, onCancel, ...hostOptions } = options;
  const { state } = options;
  const rendered = Fx.gen(function* () {
    let interaction: "pointer" | { key: string; initial: number } | undefined;

    const preview = Effect.fnUntraced(function* (value: number) {
      const changed = yield* RefSubject.modify(state, (current) => {
        const next = clamp(value, current.min, current.max);
        return next === current.value ? [undefined, current] : [next, { ...current, value: next }];
      });
      if (changed !== undefined && onValueChange) yield* onValueChange(changed);
    });
    const commit = Effect.gen(function* () {
      if (onCommit) yield* onCommit((yield* state).value);
    });
    const cancel = Effect.fnUntraced(function* (value: number, restore: boolean) {
      if (restore) yield* setValue(state, value);
      if (onCancel) yield* onCancel(value);
    });

    const drag = yield* Pointer.drag({
      start: (input: Pointer.Input<HTMLDivElement>) => {
        if (interaction) return;
        const origin = resizeOrigin(input, options);
        if (!origin) return;
        return Effect.gen(function* () {
          interaction = "pointer";
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => {
              interaction = undefined;
            }),
          );
          return origin;
        });
      },
      move: (origin, { event }) => {
        if (event.type === "pointermove") event.preventDefault();
        const coordinate = origin.vertical ? event.clientX : event.clientY;
        return preview(origin.value + (coordinate - origin.coordinate) * origin.scale);
      },
      end: () => commit,
      cancel: (origin, reason) => cancel(origin.value, reason === "escape"),
    });

    const whileEnabled = (handler: typeof drag.props.onpointermove) =>
      EventHandler.make((event: PointerEvent) =>
        Dom.currentTarget<HTMLElement>(event).getAttribute("aria-disabled") === "true"
          ? drag.cancel
          : handler.handler(event),
      );

    const finishKeyboard = (key?: string) =>
      Effect.suspend(() => {
        if (
          !interaction ||
          interaction === "pointer" ||
          (key !== undefined && key !== interaction.key)
        )
          return Effect.void;
        interaction = undefined;
        return commit;
      });
    const onkeydown = EventHandler.make(
      Effect.fnUntraced(function* (event: KeyboardEvent) {
        if (event.key === "Escape") {
          if (!interaction) return;
          if (interaction === "pointer") return yield* drag.props.onkeydown.handler(event);
          event.preventDefault();
          const { initial } = interaction;
          interaction = undefined;
          return yield* cancel(initial, true);
        }
        if (
          Dom.currentTarget<HTMLElement>(event).getAttribute("aria-disabled") === "true" ||
          interaction === "pointer"
        )
          return;
        const current = yield* state;
        const delta = keyDelta(event.key, current);
        if (delta === undefined && !["Home", "End", "Enter"].includes(event.key)) return;
        event.preventDefault();
        if (event.repeat && (!interaction || event.key === "Enter")) return;
        if (event.key === "Enter") {
          yield* finishKeyboard();
          const next = yield* toggleCollapsed(state);
          if (onValueChange && next.value !== current.value) yield* onValueChange(next.value);
          return yield* commit;
        }
        interaction = { key: event.key, initial: interaction?.initial ?? current.value };
        yield* preview(
          delta !== undefined
            ? current.value + delta
            : event.key === "Home"
              ? current.min
              : current.max,
        );
      }),
    );

    return Dom.renderHost<HTMLDivElement>()<
      HostOptions<Options>,
      WindowSplitterInternalProps<Options>,
      "",
      HostResult,
      Host
    >(
      hostOptions,
      host,
      ({ property }) => ({
        ...drag.props,
        role: "separator",
        style: pointerStyle(options),
        tabindex: property("tabIndex", 0),
        "aria-orientation": RefSubject.map(options.state, (state) => state.orientation),
        "aria-valuenow": RefSubject.map(options.state, (state) => state.value),
        "aria-valuemin": RefSubject.map(options.state, (state) => state.min),
        "aria-valuemax": RefSubject.map(options.state, (state) => state.max),
        "aria-controls": property("primaryPaneId", undefined),
        "aria-label": property("label", undefined),
        "aria-valuetext": property("valueText", undefined),
        "aria-disabled": property("disabled", false),
        onkeydown,
        onkeyup: EventHandler.make((event: KeyboardEvent) => finishKeyboard(event.key)),
        onblur: EventHandler.make<
          FocusEvent,
          Renderable.Error<Options>,
          Renderable.Services<Options>
        >(() => finishKeyboard()),
        onpointermove: whileEnabled(drag.props.onpointermove),
        onpointerup: whileEnabled(drag.props.onpointerup),
        ref: hydrationRef(options, drag.props.ref),
      }),
      "",
      (props) => html`<div ...${props}></div>`,
    );
  });
  return rendered as HostComponent<Options | Host>;
}

function keyDelta(key: string, state: State): number | undefined {
  if (state.orientation === "vertical") {
    if (key === "ArrowLeft") return -state.step;
    if (key === "ArrowRight") return state.step;
    return undefined;
  }
  if (key === "ArrowUp") return -state.step;
  if (key === "ArrowDown") return state.step;
  return undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
