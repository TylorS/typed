import { Fx } from "@typed/fx";
import { Effect, Fiber } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import * as IntersectionObserver from "../IntersectionObserver.js";

afterEach(() => {
  vi.restoreAllMocks();
});

function listen(element: Element, options?: IntersectionObserverInit) {
  return Effect.gen(function* () {
    const entries: IntersectionObserverEntry[] = [];
    const stream = IntersectionObserver.observe(element, options);

    const fiber = yield* Fx.observe(stream, (entry) => {
      entries.push(entry);
    }).pipe(Effect.forkScoped({ startImmediately: true }));

    return { entries, stop: Fiber.interrupt(fiber) };
  });
}

it("shares equivalent configurations and releases each group after its last target", async () => {
  const prototype = globalThis.IntersectionObserver.prototype;
  const observe = vi.spyOn(prototype, "observe");
  const unobserve = vi.spyOn(prototype, "unobserve");
  const disconnect = vi.spyOn(prototype, "disconnect");

  const first = document.createElement("div");
  const second = document.createElement("div");

  await Effect.gen(function* () {
    const firstTarget = yield* listen(first, { threshold: [0.3, 0] });
    const secondTarget = yield* listen(second, { threshold: [0, 0.3] });

    expect(observe.mock.contexts[0]).toBe(observe.mock.contexts[1]);

    // Each change from the default configuration requires its own observer.
    yield* listen(first);
    yield* listen(first, { root: second });
    yield* listen(first, { rootMargin: "20px" });
    yield* listen(first, { scrollMargin: "10px" });

    expect(new Set(observe.mock.contexts).size).toBe(5);

    yield* firstTarget.stop;

    expect(unobserve).toHaveBeenCalledWith(first);
    expect(disconnect).not.toHaveBeenCalled();

    yield* secondTarget.stop;

    expect(disconnect).toHaveBeenCalledTimes(1);
  }).pipe(Effect.scoped, Effect.provide(IntersectionObserver.layer), Effect.runPromise);

  expect(disconnect).toHaveBeenCalledTimes(5);
});

it("replays visibility to late subscribers and continues after the first leaves", async () => {
  const panel = document.createElement("div");
  panel.style.cssText = "position:fixed;top:0;left:0;width:20px;height:20px";
  document.body.append(panel);

  await Effect.gen(function* () {
    const original = yield* listen(panel);

    yield* Effect.promise(() =>
      vi.waitFor(() => expect(original.entries[0]?.isIntersecting).toBe(true)),
    );

    const late = yield* listen(panel, { threshold: [0] });
    yield* Effect.yieldNow;

    expect(late.entries[0]).toBe(original.entries[0]);

    yield* original.stop;

    panel.style.display = "none";

    yield* Effect.promise(() =>
      vi.waitFor(() => expect(late.entries.at(-1)?.isIntersecting).toBe(false)),
    );

    expect(original.entries).toHaveLength(1);
  }).pipe(
    Effect.scoped,
    Effect.provide(IntersectionObserver.layer),
    Effect.ensuring(Effect.sync(() => panel.remove())),
    Effect.runPromise,
  );
});

it("reports invalid intersection options without leaving a pending subscription", async () => {
  const invalid = IntersectionObserver.observe(document.body, { threshold: 2 });
  const program = Fx.drain(invalid).pipe(Effect.provide(IntersectionObserver.layer));

  await expect(Effect.runPromise(program)).rejects.toThrow();
});
