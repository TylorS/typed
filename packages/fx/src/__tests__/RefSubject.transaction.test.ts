import { Deferred, Effect, Fiber, Option } from "effect";
import { describe, expect, it } from "vitest";
import { Fx, RefSubject } from "../index.js";

describe("composed RefSubject updates", () => {
  it("reuses one handle for reads, writes and resets across a struct and tuple", () =>
    Effect.gen(function* () {
      const left = yield* RefSubject.make(0);
      const right = yield* RefSubject.make(1);
      const ref = RefSubject.struct({ pair: RefSubject.tuple([left, right]) });
      yield* ref.updates(({ get, set, delete: reset }) =>
        Effect.gen(function* () {
          expect(yield* get).toEqual({ pair: [0, 1] });
          yield* set({ pair: [2, 3] });
          expect(yield* get).toEqual({ pair: [2, 3] });
          expect(yield* reset).toEqual(Option.some({ pair: [2, 3] }));
          expect(yield* reset).toEqual(Option.none());
          expect(yield* get).toEqual({ pair: [0, 1] });
          yield* set({ pair: [4, 5] });
          expect(yield* get).toEqual({ pair: [4, 5] });
        }),
      );
      expect(yield* left).toBe(4);
      expect(yield* right).toBe(5);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("keeps semaphore ownership outside the handle and publishes the final composite snapshot", () =>
    Effect.gen(function* () {
      const left = yield* RefSubject.make(0);
      const right = yield* RefSubject.make(0);
      const pair = RefSubject.tuple([left, right]);
      const seen: number[] = [];
      const ready = yield* Deferred.make<void>();
      yield* Effect.forkScoped(
        Fx.observe(left, (value) => {
          seen.push(value);
          return Deferred.succeed(ready, undefined);
        }),
      );
      yield* Deferred.await(ready);
      yield* pair.updates((tx) =>
        Effect.gen(function* () {
          expect(Object.keys(tx).sort()).toEqual(["delete", "get", "set"]);
          yield* tx.set([1, 1]);
          yield* tx.set([2, 2]);
          expect(seen).toEqual([0]);
        }),
      );
      expect(seen).toEqual([0, 2]);
      expect(yield* pair).toEqual([2, 2]);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("publishes an accepted composite write on failure without closing the caller's scope", () =>
    Effect.gen(function* () {
      const source = yield* RefSubject.make(0);
      const pair = RefSubject.struct({ source });
      const observed: number[] = [];
      const ready = yield* Deferred.make<void>();
      yield* Effect.forkScoped(
        Fx.observe(source, (value) => {
          observed.push(value);
          return Deferred.succeed(ready, undefined);
        }),
      );
      yield* Deferred.await(ready);
      let closed = false;
      yield* Effect.scoped(
        Effect.gen(function* () {
          const failure = yield* Effect.flip(
            pair.updates(({ set }) =>
              Effect.gen(function* () {
                yield* Effect.addFinalizer(() =>
                  Effect.sync(() => {
                    closed = true;
                  }),
                );
                yield* set({ source: 1 });
                return yield* Effect.fail("aborted");
              }),
            ),
          );
          expect(failure).toBe("aborted");
          expect(observed).toEqual([0, 1]);
          expect(closed).toBe(false);
        }),
      );
      expect(closed).toBe(true);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("shares source permits across transformed views and opposite member orders", () =>
    Effect.gen(function* () {
      const left = yield* RefSubject.make(0);
      const right = yield* RefSubject.make(0);
      const view = RefSubject.transform(left, String, Number);
      const pair = RefSubject.tuple([view, right]);
      const reversed = RefSubject.struct({ right, left });
      const [first, second] = yield* pair.semaphores;
      const [other, shared] = yield* reversed.semaphores;
      expect(first).toBe(shared);
      expect(second).toBe(other);

      const update = RefSubject.makeUpdates(pair.semaphores, pair.getSetDelete);
      yield* Effect.all(
        [
          update(({ get, set }) =>
            Effect.flatMap(get, ([l, r]) => set([String(Number(l) + 1), r + 1])),
          ),
          RefSubject.update(reversed, ({ right, left }) => ({ right: right + 1, left: left + 1 })),
        ],
        { concurrency: "unbounded" },
      ).pipe(Effect.timeout("500 millis"));
      expect(yield* pair).toEqual(["2", 2]);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("runs independent member writes concurrently", () =>
    Effect.gen(function* () {
      const left = yield* RefSubject.make(0);
      const right = yield* RefSubject.make(0);
      const started = yield* Deferred.make<void>();
      const first = RefSubject.transformEffect(
        left,
        (value) => Effect.succeed(value),
        (_, next) => Effect.as(Deferred.await(started), next),
      );
      const second = RefSubject.transformEffect(
        right,
        (value) => Effect.succeed(value),
        (_, next) => Effect.as(Deferred.succeed(started, undefined), next),
      );
      const pair = RefSubject.tuple([first, second]);
      yield* RefSubject.set(pair, [1, 2]).pipe(Effect.timeout("500 millis"));
      expect(yield* pair).toEqual([1, 2]);
    }).pipe(Effect.scoped, Effect.runPromise));

  it("releases all permits on interruption and writes aliased views in order", () =>
    Effect.gen(function* () {
      const source = yield* RefSubject.make({ x: 0, y: 0 });
      const other = yield* RefSubject.make(0);
      const x = RefSubject.transformEffect(
        source,
        (s) => Effect.succeed(s.x),
        (s, x) => Effect.succeed({ ...s, x }),
      );
      const y = RefSubject.transformEffect(
        source,
        (s) => Effect.succeed(s.y),
        (s, y) => Effect.succeed({ ...s, y }),
      );
      const composite = RefSubject.struct({ pair: RefSubject.tuple([x, other]), y });
      const entered = yield* Deferred.make<void>();
      const fiber = yield* Effect.forkScoped(
        composite.updates(() => Effect.andThen(Deferred.succeed(entered, undefined), Effect.never)),
      );
      yield* Deferred.await(entered);
      yield* Fiber.interrupt(fiber);
      yield* composite.onSuccess({ pair: [1, 2], y: 3 }).pipe(Effect.timeout("500 millis"));
      expect(yield* source).toEqual({ x: 1, y: 3 });
      expect(yield* other).toBe(2);
    }).pipe(Effect.scoped, Effect.runPromise));
});
