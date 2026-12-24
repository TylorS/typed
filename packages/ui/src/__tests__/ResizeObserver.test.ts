import { Fx } from "@typed/fx";
import { Cause, Effect, Exit, Fiber } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { ResizeObserver } from "../index.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubObserver() {
  const observe = vi.fn();
  const unobserve = vi.fn();
  const disconnect = vi.fn();
  let notify!: (entries: ResizeObserverEntry[]) => void;

  const NativeObserver = vi.fn(
    class {
      observe = observe;
      unobserve = unobserve;
      disconnect = disconnect;

      constructor(callback: typeof notify) {
        notify = callback;
      }
    },
  );

  vi.stubGlobal("ResizeObserver", NativeObserver);

  return {
    NativeObserver,
    observe,
    unobserve,
    disconnect,
    deliver: (...entries: ResizeObserverEntry[]) => notify(entries),
  };
}

function listen(element: Element, options?: ResizeObserverOptions) {
  return Effect.gen(function* () {
    const entries: ResizeObserverEntry[] = [];
    const stream = ResizeObserver.observe(element, options);

    const fiber = yield* Fx.observe(stream, (entry) => {
      entries.push(entry);
    }).pipe(Effect.forkScoped({ startImmediately: true }));

    return { entries, stop: Fiber.interrupt(fiber) };
  });
}

it("routes batched entries by target using one observer per layer", async () => {
  const native = stubObserver();
  const chart = { target: { id: "chart" } } as ResizeObserverEntry;
  const panel = { target: { id: "panel" } } as ResizeObserverEntry;

  await Effect.gen(function* () {
    const chartListener = yield* listen(chart.target);
    const panelListener = yield* listen(panel.target, { box: "border-box" });

    expect(native.NativeObserver).toHaveBeenCalledTimes(1);
    expect(native.observe).toHaveBeenCalledWith(panel.target, { box: "border-box" });

    native.deliver(chart, panel);
    yield* Effect.yieldNow;

    expect(chartListener.entries).toEqual([chart]);
    expect(panelListener.entries).toEqual([panel]);

    yield* chartListener.stop;

    expect(native.unobserve).toHaveBeenCalledExactlyOnceWith(chart.target);
    expect(native.disconnect).not.toHaveBeenCalled();
  }).pipe(Effect.scoped, Effect.provide(ResizeObserver.layer), Effect.runPromise);

  expect(native.unobserve).toHaveBeenCalledWith(panel.target);
  expect(native.disconnect).toHaveBeenCalledTimes(1);
});

it("replays the latest entry and unobserves only after the last subscriber leaves", async () => {
  const native = stubObserver();
  const initial = { target: { id: "chart" } } as ResizeObserverEntry;
  const resized = { ...initial, contentRect: { width: 200 } } as ResizeObserverEntry;

  await Effect.gen(function* () {
    const first = yield* listen(initial.target);
    native.deliver(initial);

    const second = yield* listen(initial.target, { box: "content-box" });
    yield* Effect.yieldNow;

    expect(native.observe).toHaveBeenCalledTimes(1);
    expect(second.entries).toEqual([initial]);

    yield* first.stop;
    expect(native.unobserve).not.toHaveBeenCalled();

    native.deliver(resized);
    yield* Effect.yieldNow;

    expect(first.entries).toEqual([initial]);
    expect(second.entries).toEqual([initial, resized]);

    yield* second.stop;
    expect(native.unobserve).toHaveBeenCalledExactlyOnceWith(initial.target);
  }).pipe(Effect.scoped, Effect.provide(ResizeObserver.layer), Effect.runPromise);
});

it("rejects a conflicting box without replacing the existing observation", async () => {
  const native = stubObserver();
  const entry = { target: { id: "chart" } } as ResizeObserverEntry;

  await Effect.gen(function* () {
    const listener = yield* listen(entry.target);
    const conflict = ResizeObserver.observe(entry.target, { box: "border-box" });
    const exit = yield* Effect.exit(Fx.drain(conflict));

    if (Exit.isSuccess(exit)) throw new Error("Expected conflicting observation to fail");
    expect(Cause.pretty(exit.cause)).toContain("already observed with content-box");
    expect(native.observe).toHaveBeenCalledTimes(1);

    native.deliver(entry);
    yield* Effect.yieldNow;

    expect(listener.entries).toEqual([entry]);
  }).pipe(Effect.scoped, Effect.provide(ResizeObserver.layer), Effect.runPromise);
});
