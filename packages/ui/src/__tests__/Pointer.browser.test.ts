import { Deferred, Effect, Exit, Option, Scope } from "effect";
import { Fx } from "@typed/fx";
import { DomRenderTemplate, html, render } from "@typed/template";
import { expect, it, vi } from "vitest";
import * as Pointer from "../Pointer.js";

function mount(props: Pointer.DragProps<HTMLElement, never, never>) {
  return Effect.gen(function* () {
    yield* render(html`<div ...${props}></div>`, document.body).pipe(Fx.take(1), Fx.drain);
    const element = document.body.firstElementChild as HTMLElement;
    let captured = false;
    const capture = vi.spyOn(element, "setPointerCapture").mockImplementation(() => {
      captured = true;
    });
    vi.spyOn(element, "hasPointerCapture").mockImplementation(() => captured);
    const release = vi.spyOn(element, "releasePointerCapture").mockImplementation(() => {
      captured = false;
    });
    const pointer = (type: string, clientX: number, pointerId = 1, buttons = 1) =>
      element.dispatchEvent(
        new PointerEvent(type, {
          clientX,
          pointerId,
          buttons,
          isPrimary: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    const escape = () =>
      element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return { pointer, escape, capture, release };
  });
}

it("accepts one eligible press, starts lazily and delivers the threshold movement", () =>
  Effect.gen(function* () {
    const calls: string[] = [];
    const drag = yield* Pointer.drag({
      threshold: 5,
      start: ({ event }) => {
        if (event.clientX === 0) return;
        return Effect.gen(function* () {
          calls.push("start");
          yield* Effect.addFinalizer(() => Effect.sync(() => calls.push("close")));
          return event.clientX;
        });
      },
      move: (from, { event }) => Effect.sync(() => calls.push(String(event.clientX - from))),
      end: () => Effect.sync(() => calls.push("end")),
      cancel: (_, reason) => Effect.sync(() => calls.push(reason)),
    });
    const { pointer, capture, release } = yield* mount(drag.props);
    pointer("pointerdown", 0);
    pointer("pointermove", 10);
    pointer("pointerdown", 10);
    pointer("pointermove", 14);
    pointer("pointerup", 14);
    expect(calls).toEqual([]);
    expect(yield* drag.dragging).toBe(false);
    pointer("pointerdown", 20);
    pointer("pointermove", 40, 2);
    expect(capture).not.toHaveBeenCalled();
    pointer("pointermove", 25);
    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
    expect(yield* drag.active).toEqual(Option.some(20));
    pointer("pointerup", 30);
    pointer("lostpointercapture", 30);
    yield* Effect.promise(() =>
      vi.waitFor(() => expect(calls).toEqual(["start", "5", "10", "end", "close"])),
    );
    expect(release).toHaveBeenCalledTimes(1);
    expect(yield* drag.active).toEqual(Option.none());
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise));

it("retains the latest move during startup and interrupts partial acquisition on release", () =>
  Effect.gen(function* () {
    const gate = yield* Deferred.make<void>();
    const calls: string[] = [];
    const drag = yield* Pointer.drag({
      start: () =>
        Effect.gen(function* () {
          yield* Effect.addFinalizer(() => Effect.sync(() => calls.push("close")));
          yield* Deferred.await(gate);
          return 1;
        }),
      move: (_, { event }) => Effect.sync(() => calls.push(String(event.clientX))),
      end: () => Effect.sync(() => calls.push("end")),
      cancel: () => Effect.sync(() => calls.push("cancel")),
    });
    const { pointer, release } = yield* mount(drag.props);
    pointer("pointerdown", 1);
    expect(yield* drag.dragging).toBe(true);
    expect(yield* drag.active).toEqual(Option.none());
    pointer("pointerup", 2);
    expect(release).toHaveBeenCalledTimes(1);
    yield* Effect.promise(() => vi.waitFor(() => expect(calls).toEqual(["close"])));
    pointer("pointerdown", 3);
    pointer("pointermove", 4);
    pointer("pointermove", 5);
    yield* Deferred.succeed(gate, undefined);
    yield* Effect.promise(() => vi.waitFor(() => expect(calls).toEqual(["close", "5"])));
    pointer("pointerup", 5);
    yield* Effect.promise(() =>
      vi.waitFor(() => expect(calls).toEqual(["close", "5", "end", "close"])),
    );
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise));

it.each(["release", "escape"])("serializes busy moves and handles %s during drain", (action) =>
  Effect.gen(function* () {
    const gate = yield* Deferred.make<void>();
    const calls: string[] = [];
    const drag = yield* Pointer.drag({
      start: () =>
        Effect.gen(function* () {
          yield* Effect.addFinalizer(() => Effect.sync(() => calls.push("close")));
          return "ready";
        }),
      move: (_, { event }) =>
        Effect.gen(function* () {
          calls.push(String(event.clientX));
          yield* Deferred.await(gate);
        }),
      end: () => Effect.sync(() => calls.push("end")),
      cancel: (_, reason) => Effect.sync(() => calls.push(reason)),
    });
    const { pointer, release, escape } = yield* mount(drag.props);
    pointer("pointerdown", 1);
    pointer("pointermove", 2);
    pointer("pointermove", 3);
    pointer("pointermove", 4);
    pointer("pointerup", 4);
    pointer("lostpointercapture", 4);
    expect(release).toHaveBeenCalledTimes(1);
    expect(yield* drag.dragging).toBe(false);
    expect(yield* drag.active).toEqual(Option.some("ready"));
    expect(calls).toEqual(["2"]);
    if (action === "escape") escape();
    yield* Deferred.succeed(gate, undefined);
    const expected = action === "escape" ? ["2", "escape", "close"] : ["2", "4", "end", "close"];
    yield* Effect.promise(() => vi.waitFor(() => expect(calls).toEqual(expected)));
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise),
);

it("cancels once per gesture and releases capture when the host unmounts", () =>
  Effect.gen(function* () {
    const reasons: Pointer.CancelReason[] = [];
    const drag = yield* Pointer.drag({
      start: () => Effect.void,
      cancel: (_, reason) => Effect.sync(() => reasons.push(reason)),
    });
    const scope = yield* Scope.make();
    const { pointer, release } = yield* Scope.provide(mount(drag.props), scope);
    for (const reason of ["pointercancel", "lostpointercapture", "buttons", "manual"] as const) {
      pointer("pointerdown", 1);
      if (reason === "manual") yield* drag.cancel;
      else if (reason === "buttons") pointer("pointermove", 3, 1, 0);
      else pointer(reason, 3);
      pointer("pointercancel", 4);
      yield* Effect.promise(() => vi.waitFor(() => expect(reasons.at(-1)).toBe(reason)));
    }
    pointer("pointerdown", 5);
    yield* Scope.close(scope, Exit.void);
    expect(release).toHaveBeenCalledTimes(5);
    expect(reasons).toEqual(["pointercancel", "lostpointercapture", "buttons", "manual"]);
    expect(yield* drag.dragging).toBe(false);
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise));

it("tracks a pending press outside the host until release or activation", () =>
  Effect.gen(function* () {
    const calls: number[] = [];
    const drag = yield* Pointer.drag({
      threshold: 5,
      start: ({ event }) => Effect.succeed(event.clientX),
      move: (from, { event }) => Effect.sync(() => calls.push(event.clientX - from)),
    });
    const { pointer, capture } = yield* mount(drag.props);
    const outside = (type: string, clientX: number) =>
      document.body.dispatchEvent(
        new PointerEvent(type, { pointerId: 1, clientX, bubbles: true, buttons: 1 }),
      );
    pointer("pointerdown", 1);
    outside("pointerup", 3);
    pointer("pointerdown", 10);
    outside("pointermove", 17);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([7]);
    pointer("pointerup", 17);
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise));

it("processes the newest queued move before release and skips a duplicate final position", () =>
  Effect.gen(function* () {
    const gate = yield* Deferred.make<void>();
    const calls: string[] = [];
    const drag = yield* Pointer.drag({
      start: () => Effect.void,
      move: (_, { event }) =>
        Effect.gen(function* () {
          calls.push("move " + event.clientX);
          yield* Deferred.await(gate);
        }),
      end: (_, { event }) => Effect.sync(() => calls.push("end " + event.clientX)),
    });
    const { pointer } = yield* mount(drag.props);
    pointer("pointerdown", 0);
    pointer("pointermove", 1);
    pointer("pointermove", 2);
    pointer("pointermove", 3);
    expect(calls).toEqual(["move 1"]);
    yield* Deferred.succeed(gate, undefined);
    yield* Effect.promise(() => vi.waitFor(() => expect(calls).toEqual(["move 1", "move 3"])));
    pointer("pointerup", 3);
    expect(calls).toEqual(["move 1", "move 3", "end 3"]);
  }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise));
