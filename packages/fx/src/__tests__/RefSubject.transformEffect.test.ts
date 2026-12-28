import { Deferred, Effect, Exit, Fiber, Option, Scope, Stream } from "effect";
import { describe, expect, it } from "vitest";
import { Fx, RefSubject } from "../index.js";

type Layout = { readonly selected: number; readonly title: string };
const initial: Layout = { selected: 1, title: "First" };
class CurrentLayout extends RefSubject.Service<CurrentLayout, Layout>()("test/CurrentLayout") {}

const selected = RefSubject.transformEffect(
  (layout: Layout) =>
    layout.selected < 0 ? Effect.fail("read") : Effect.succeed(String(layout.selected)),
  (layout, next) =>
    isNaN(Number(next))
      ? Effect.fail("write")
      : Effect.succeed({ ...layout, selected: Number(next) }),
);

describe("RefSubject.transformEffect", () => {
  it("projects normalized writes and shares the source transaction, version and reset", () =>
    Effect.gen(function* () {
      const source = yield* RefSubject.make(initial);
      const view = selected(source);
      expect(yield* RefSubject.reset(view)).toEqual(Option.none());
      expect(yield* view).toBe("1");
      expect(yield* RefSubject.set(view, "02")).toBe("2");
      expect(yield* RefSubject.update(view, (n) => n + "0")).toBe("20");
      expect(yield* RefSubject.updateEffect(view, (n) => Effect.succeed(n + "1"))).toBe("201");
      expect(yield* RefSubject.modify(view, (n) => [n, "3"])).toBe("201");
      expect(yield* RefSubject.modifyEffect(view, (n) => Effect.succeed([n, "4"] as const))).toBe(
        "3",
      );
      yield* RefSubject.runUpdates(view, ({ get, set }) =>
        Effect.gen(function* () {
          expect(yield* get).toBe("4");
          yield* set("5");
          expect(yield* get).toBe("5");
          yield* set("6");
        }),
      );
      expect(yield* source).toEqual({ ...initial, selected: 6 });
      yield* view.onSuccess("7");
      expect(yield* view.version).toBe(yield* source.version);
      expect(yield* RefSubject.reset(view)).toEqual(Option.some("7"));
      expect(yield* source).toEqual(initial);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("does not publish rejected writes or reset a value that fails projection", () =>
    Effect.gen(function* () {
      const source = yield* RefSubject.make(initial);
      const view = selected(source);
      yield* view;
      const version = yield* source.version;
      expect(yield* Effect.flip(RefSubject.set(view, "bad"))).toBe("write");
      expect(yield* Effect.flip(RefSubject.set(view, "-1"))).toBe("read");
      expect(Exit.isFailure(yield* Effect.exit(view.onSuccess("bad")))).toBe(true);
      expect(yield* source).toBe(initial);
      expect(yield* source.version).toBe(version);
      yield* RefSubject.set(source, { ...initial, selected: -2 });
      expect(yield* Effect.flip(view)).toBe("read");
      expect(yield* Effect.flip(Fx.first(view))).toBe("read");
      expect(yield* Effect.flip(RefSubject.update(view, () => "8"))).toBe("read");
      expect(yield* Effect.flip(RefSubject.reset(view))).toBe("read");
      expect((yield* source).selected).toBe(-2);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("serializes a suspended reverse mapping with source updates, including through a struct", () =>
    Effect.gen(function* () {
      const entered = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const view = RefSubject.transformEffect(
        CurrentLayout,
        (layout) => Effect.succeed(layout.selected),
        (layout, next) =>
          Effect.gen(function* () {
            yield* Deferred.succeed(entered, undefined);
            yield* Deferred.await(release);
            return { ...layout, selected: next };
          }),
      );
      const write = yield* Effect.forkScoped(
        RefSubject.set(RefSubject.struct({ view }), { view: 9 }),
      );
      yield* Deferred.await(entered);
      const concurrent = yield* Effect.forkScoped(
        RefSubject.update(CurrentLayout, (layout) => ({ ...layout, title: "Second" })),
        { startImmediately: true },
      );
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(write);
      yield* Fiber.join(concurrent);
      expect(yield* CurrentLayout).toEqual({ selected: 9, title: "Second" });
      yield* Effect.all(
        Array.from({ length: 10 }, () => RefSubject.update(view, (n) => n + 1)),
        { concurrency: "unbounded" },
      );
      expect(yield* CurrentLayout).toEqual({ selected: 19, title: "Second" });
    }).pipe(Effect.provide(CurrentLayout.make(initial)), Effect.scoped, Effect.runPromise));

  it("preserves both fields when a composite writes two views of one source", () =>
    Effect.gen(function* () {
      const source = yield* RefSubject.make(initial);
      const title = RefSubject.transformEffect(
        source,
        (layout) => Effect.succeed(layout.title),
        (layout, title) => Effect.as(Effect.yieldNow, { ...layout, title }),
      );
      const fields = RefSubject.tuple([title, selected(source)]);
      expect(yield* RefSubject.set(fields, ["Updated", "2"])).toEqual(["Updated", "2"]);
      expect(yield* source).toEqual({ selected: 2, title: "Updated" });
    }).pipe(Effect.scoped, Effect.runPromise));

  it("waits for a delayed source without blocking its first event or losing the next one", () =>
    Effect.gen(function* () {
      const start = yield* Deferred.make<void>();
      const writing = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const finished = yield* Deferred.make<void>();
      const source = yield* RefSubject.fromFx(
        Fx.make<number>((sink) =>
          Effect.gen(function* () {
            yield* Deferred.await(start);
            yield* sink.onSuccess(1);
            yield* Deferred.await(writing);
            yield* sink.onSuccess(3);
            yield* Deferred.succeed(finished, undefined);
          }),
        ),
      );
      const view = RefSubject.transformEffect(
        source,
        (value) => Effect.succeed(value),
        (current, delta) =>
          Effect.gen(function* () {
            yield* Deferred.succeed(writing, undefined);
            yield* Deferred.await(release);
            return current + delta;
          }),
      );
      const write = yield* Effect.forkScoped(RefSubject.set(view, 1), { startImmediately: true });
      yield* Deferred.succeed(start, undefined);
      yield* Deferred.await(writing);
      expect(yield* source).toBe(1);
      yield* Deferred.succeed(release, undefined);
      expect(yield* Fiber.join(write)).toBe(2);
      yield* Deferred.await(finished);
      expect(yield* source).toBe(3);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("propagates the first stream failure to a waiting write", () =>
    Effect.gen(function* () {
      const start = yield* Deferred.make<void>();
      const source = yield* RefSubject.fromStream<Layout, string, never>(
        Stream.fromEffect(Effect.andThen(Deferred.await(start), Effect.fail("offline"))),
      );
      const write = yield* Effect.forkScoped(Effect.flip(RefSubject.set(selected(source), "3")), {
        startImmediately: true,
      });
      yield* Deferred.succeed(start, undefined);
      expect(yield* Fiber.join(write)).toBe("offline");
    }).pipe(Effect.scoped, Effect.runPromise));

  it("interrupts a waiting view when the source scope closes", () =>
    Effect.gen(function* () {
      const scope = yield* Scope.make();
      const source = yield* Scope.provide(RefSubject.fromFx<Layout, never, never>(Fx.never), scope);
      const write = yield* Effect.forkScoped(RefSubject.set(selected(source), "3"), {
        startImmediately: true,
      });
      yield* Scope.close(scope, Exit.void);
      expect(Exit.hasInterrupts(yield* Fiber.await(write))).toBe(true);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("borrows the service subscription only while observed", () =>
    Effect.gen(function* () {
      const view = selected(CurrentLayout);
      const seen: string[] = [];
      expect(yield* view.subscriberCount).toBe(0);
      yield* Effect.scoped(
        Effect.gen(function* () {
          const ready = yield* Deferred.make<void>();
          yield* Effect.forkScoped(
            Fx.observe(view, (value) => {
              seen.push(value);
              return Deferred.succeed(ready, undefined);
            }),
          );
          yield* Deferred.await(ready);
          expect(yield* CurrentLayout.subscriberCount).toBe(1);
          yield* RefSubject.set(CurrentLayout, { selected: 2, title: "Second" });
          yield* RefSubject.set(view, "3");
          expect(yield* CurrentLayout).toEqual({ selected: 3, title: "Second" });
        }),
      );
      expect(seen).toEqual(["1", "2", "3"]);
      expect(yield* CurrentLayout.subscriberCount).toBe(0);
    }).pipe(Effect.provide(CurrentLayout.make(initial)), Effect.runPromise));
});
