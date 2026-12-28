/**
 * Toolbar is a roving-focus composite with toolbar and button roles. Orientation and RTL control
 * Arrow-key order; Home and End select the document-order endpoints.
 *
 * @remarks
 * The module keeps policy, state transitions, and DOM rendering separable so applications can use
 * the state and pure operations without mounting UI, or supply custom hosts without replacing native
 * events and browser-owned focus.
 *
 * Learn the interaction in the [Toolbar guide](/explore/ui-toolbar).
 *
 * @since 1.0.0
 * @category modules
 * @packageDocumentation
 */
import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type { Fx } from "@typed/fx/Fx";
import { RefSubject } from "@typed/fx";
import {
  EventHandler,
  html,
  type Renderable,
  type RenderEvent,
  type RenderTemplate,
} from "@typed/template";
import * as Collection from "./Collection.js";
import * as Composite from "./Composite.js";
import { hydrationRef } from "./Dom/State.js";
import * as Dom from "./Dom.js";
import type { HostResult } from "./Dom/Types.js";

/**
 * The active command and arrow-navigation policy.
 * Formatting preferences such as bold or italic are separate application state.
 *
 * @since 1.0.0
 * @category Command focus
 */
export interface State extends Composite.State {}
/**
 * Initial Toolbar values. Uses Composite defaults unless overridden.
 *
 * @since 1.0.0
 * @category Command focus
 */
export type InitialState = Composite.InitialState;
/**
 * Effect Schema used by makeState to encode, decode, and hydrate Toolbar state.
 *
 * @remarks
 * @example
 * ```ts
 *  * import * as Toolbar from "@typed/ui/Toolbar";
 *
 * const decodeState = Schema.decodeUnknownEffect(Toolbar.StateSchema);
 * ```
 * @since 1.0.0
 * @category Command focus
 */
export const StateSchema = Composite.StateSchema;

/**
 * Creates hydrated Toolbar state. Uses Composite defaults unless overridden.
 *
 * @remarks
 * The returned Effect creates the RefSubject when run. That state is renderer-independent;
 * collection registrations belong to the separate Scope that runs register or ref, not to state
 * creation.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import * as Toolbar from "@typed/ui/Toolbar";
 *
 * const program = Effect.scoped(
 *   Effect.gen(function* () {
 *     const state = yield* Toolbar.makeState({});
 *     const collection = yield* Toolbar.makeCollection();
 *     return { state: yield* state, collection: yield* collection };
 *   }),
 * );
 * ```
 * @since 1.0.0
 * @category Command focus
 */
export function makeState(initial: InitialState = {}) {
  return Composite.makeState(initial);
}

/**
 * Creates a scoped Collection for Toolbar items.
 *
 * @remarks
 * The returned Effect allocates the RefSubject in the caller's Scope. Each later registration is
 * owned by the Scope that runs register, independently of this construction Effect.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import * as Toolbar from "@typed/ui/Toolbar";
 *
 * const program = Effect.scoped(
 *   Effect.gen(function* () {
 *     const collection = yield* Toolbar.makeCollection();
 *     return yield* collection;
 *   }),
 * );
 * ```
 * @since 1.0.0
 * @category Command registration
 */
export const makeCollection = Collection.makeState<string>;

/**
 * Inputs accepted by Toolbar.Root in addition to the shared DOM host options.
 *
 * @since 1.0.0
 * @category Toolbar surface
 */
export interface RootOptions extends Dom.HostOptions<HTMLDivElement> {
  /**
   * Renderer-independent RefSubject state consumed by this component or operation.
   * @since 1.0.0
   * @category State connection
   */
  readonly state: RefSubject.Any<State>;
  /**
   * Item registry used for collection-driven keyboard behavior and mounted ordering.
   * @since 1.0.0
   * @category Item registration
   */
  readonly collection?: RefSubject.Any<Collection.State<string>>;
  /**
   * Renderable child content for the component host.
   * @since 1.0.0
   * @category Rendered content
   */
  readonly content: Renderable.Any;
  /**
   * Accessible label rendered through aria-label.
   * @since 1.0.0
   * @category Accessible naming
   */
  readonly label?: Renderable.Any<string | null | undefined>;
}

function rootProps<
  const Options extends RootOptions,
  C extends RefSubject.Any<Collection.State<string>> = NonNullable<Options["collection"]>,
>(options: Readonly<Options> & { readonly collection?: C }) {
  const { state, collection } = options;
  const onfocus =
    collection === undefined
      ? undefined
      : Effect.gen(function* () {
          if ((yield* state).activeId !== null) return;
          yield* Composite.moveAndFocus({ state, collection }, "first");
        });
  const onkeydown =
    collection === undefined
      ? undefined
      : EventHandler.make(
          Effect.fn(function* (event: KeyboardEvent) {
            if (event.key === "Enter" || event.key === " ") {
              const activeId = (yield* state).activeId;
              const item =
                activeId === null
                  ? undefined
                  : (yield* collection).find((candidate) => candidate.id === activeId);
              const click =
                item?.disabled === true ? undefined : Reflect.get(item?.element ?? {}, "click");
              if (typeof click === "function") {
                event.preventDefault();
                yield* Effect.sync(() => click.call(item!.element));
              }
              return;
            }
            const direction = Composite.keyMove(event, yield* state);
            if (direction === undefined) return;
            event.preventDefault();
            yield* Composite.moveAndFocus({ state, collection }, direction);
          }),
        );
  return ({ property }: Dom.InternalPropsHelpers<Options>) =>
    ({
      role: "toolbar",
      "aria-label": property("label", undefined),
      "aria-orientation": RefSubject.map(state, (state) => state.orientation),
      tabindex: Composite.rootTabIndex(state),
      onfocus,
      onkeydown,
      ref: hydrationRef(options),
    }) as const;
}
type RootProps<Options extends RootOptions> = ReturnType<ReturnType<typeof rootProps<Options>>>;

/**
 * Renders the toolbar root and moves roving focus through registered items in DOM order.
 *
 * @remarks
 * The returned Fx installs DOM refs, native listeners, state subscriptions, and optional
 * collection registrations only when rendered. The rendering Scope removes those resources;
 * unrelated nodes and attributes remain caller-owned.
 *
 * @since 1.0.0
 * @category Toolbar surface
 */
export function Root<const Options extends RootOptions, const Host extends HostResult = never>(
  options: Options,
  host?: Dom.HostOverride<
    Dom.RenderHostProps<Options, RootProps<Options>>,
    Options["content"],
    Host
  >,
): Fx<
  RenderEvent,
  Renderable.Error<Options | Host>,
  Renderable.Services<Options | Host> | Scope.Scope | RenderTemplate
> {
  return Dom.renderHost<HTMLDivElement>()<
    Options,
    RootProps<Options>,
    Options["content"],
    HostResult,
    Host
  >(options, host, rootProps<Options>(options), options.content, (props, content) => {
    return html`<div ...${props}>${content}</div>`;
  });
}

/**
 * Consumer-facing alias of the canonical Toolbar component with identical behavior and lifetime.
 *
 * @remarks
 * The alias acquires nothing. Rendering it has exactly the canonical component's Scope and DOM
 * ownership contract.
 *
 * @since 1.0.0
 * @category Toolbar surface
 */
export const Toolbar = Root;

/**
 * Inputs accepted by Toolbar.Item in addition to the shared DOM host options.
 *
 * @since 1.0.0
 * @category Toolbar commands
 */
export interface ItemOptions extends Dom.HostOptions<HTMLDivElement> {
  /**
   * Renderer-independent RefSubject state consumed by this component or operation.
   * @since 1.0.0
   * @category State connection
   */
  readonly state: RefSubject.Any<State>;
  /**
   * Item registry used for collection-driven keyboard behavior and mounted ordering.
   * @since 1.0.0
   * @category Item registration
   */
  readonly collection?: RefSubject.Any<Collection.State<string>>;
  /**
   * Stable id used for collection identity and ARIA relationships.
   * @since 1.0.0
   * @category Identity and relationships
   */
  readonly id: string;
  /**
   * Renderable child content for the component host.
   * @since 1.0.0
   * @category Rendered content
   */
  readonly content: Renderable.Any;
  /**
   * Search text used by typeahead independently of rendered markup.
   * @since 1.0.0
   * @category Text matching
   */
  readonly textValue?: string;
  /**
   * Flag used by collection movement and widget handlers to skip activation by default.
   * @since 1.0.0
   * @category Availability
   */
  readonly disabled?: boolean;
}

function itemProps<const Options extends ItemOptions>(options: Readonly<Options>) {
  const { state, collection } = options;
  const activate =
    options.disabled === true
      ? Effect.void
      : RefSubject.update(state, (state) => ({ ...state, activeId: options.id }));
  const register =
    collection === undefined
      ? undefined
      : Collection.ref(collection, {
          id: options.id,
          value: options.id,
          textValue: options.textValue ?? options.id,
          disabled: options.disabled,
        });
  return () =>
    ({
      id: options.id,
      role: "button",
      "aria-disabled": options.disabled ?? false,
      tabindex: Composite.tabIndex(state, options.id),
      onfocus: activate,
      ref: register,
    }) as const;
}
type ItemProps<Options extends ItemOptions> = ReturnType<ReturnType<typeof itemProps<Options>>>;

/**
 * Renders and optionally registers a toolbar button; focus activates it unless disabled.
 *
 * @remarks
 * The returned Fx installs DOM refs, native listeners, state subscriptions, and optional
 * collection registrations only when rendered. The rendering Scope removes those resources;
 * unrelated nodes and attributes remain caller-owned.
 *
 * @since 1.0.0
 * @category Toolbar commands
 */
export function Item<const Options extends ItemOptions, const Host extends HostResult = never>(
  options: Options,
  host?: Dom.HostOverride<
    Dom.RenderHostProps<Options, ItemProps<Options>>,
    Options["content"],
    Host
  >,
): Fx<
  RenderEvent,
  Renderable.Error<Options | Host>,
  Renderable.Services<Options | Host> | Scope.Scope | RenderTemplate
> {
  return Dom.renderHost<HTMLDivElement>()<
    Options,
    ItemProps<Options>,
    Options["content"],
    HostResult,
    Host
  >(
    options,
    host,
    itemProps<Options>(options),
    options.content,
    (props, content) => html`<div ...${props}>${content}</div>`,
  );
}
