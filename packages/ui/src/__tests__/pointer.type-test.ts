import type { Effect, Option, Scope } from "effect";
import type { Fx, RefSubject } from "@typed/fx";
import { html, type Renderable, type RenderTemplate } from "@typed/template";
import { expectTypeOf } from "vitest";
import { Pointer, WindowSplitter } from "@typed/ui";

declare const start: Effect.Effect<{ origin: number }, "start", "read" | Scope.Scope>;
declare const move: Effect.Effect<void, "move", "write">;
declare const end: Effect.Effect<void, "end", "save">;
declare const cancel: Effect.Effect<void, "cancel", "reset">;

const drag = Pointer.drag({
  start: ({ event }: Pointer.Input<HTMLButtonElement>) => (event.isPrimary ? start : undefined),
  move: (gesture, input) => {
    expectTypeOf(gesture.origin).toEqualTypeOf<number>();
    expectTypeOf(input.element).toEqualTypeOf<HTMLButtonElement>();
    return move;
  },
  end: () => end,
  cancel: (_, reason) => {
    expectTypeOf(reason).toEqualTypeOf<Pointer.CancelReason>();
    return cancel;
  },
});
type Drag = Effect.Success<typeof drag>;
expectTypeOf<Effect.Services<typeof drag>>().toEqualTypeOf<Scope.Scope>();
expectTypeOf<Drag["active"]>().toEqualTypeOf<
  RefSubject.Computed<Option.Option<{ origin: number }>>
>();
expectTypeOf<Renderable.Error<Drag["props"]>>().toEqualTypeOf<
  "start" | "move" | "end" | "cancel"
>();
expectTypeOf<Renderable.Services<Drag["props"]>>().toEqualTypeOf<
  Scope.Scope | "read" | "write" | "save" | "reset"
>();

declare const plain: RefSubject.RefSubject<WindowSplitter.State>;
const basic = WindowSplitter.WindowSplitter({ state: plain, primaryPaneId: "pane" });
expectTypeOf<Fx.Fx.Error<typeof basic>>().toEqualTypeOf<never>();
expectTypeOf<Fx.Fx.Services<typeof basic>>().toEqualTypeOf<Scope.Scope | RenderTemplate>();

declare const state: RefSubject.RefSubject<WindowSplitter.State, "size", "layout">;
const splitter = WindowSplitter.WindowSplitter(
  {
    state,
    primaryPaneId: "pane",
    onValueChange: () => move,
    onCommit: () => end,
    onCancel: () => cancel,
  },
  (props) => {
    expectTypeOf(props).not.toHaveProperty("onCancel");
    return html`<div ...${props}></div>`;
  },
);
expectTypeOf<Fx.Fx.Error<typeof splitter>>().toEqualTypeOf<"size" | "move" | "end" | "cancel">();
expectTypeOf<Fx.Fx.Services<typeof splitter>>().toEqualTypeOf<
  Scope.Scope | "layout" | "write" | "save" | "reset" | RenderTemplate
>();
