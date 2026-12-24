import { Fx } from "@typed/fx";
import { Effect, Fiber } from "effect";
import { expect, it, vi } from "vitest";
import * as MutationObserver from "../MutationObserver.js";

function listen(target: Node, options: MutationObserverInit) {
  return Effect.gen(function* () {
    const batches: ReadonlyArray<MutationRecord>[] = [];
    const stream = MutationObserver.observe(target, options);

    const fiber = yield* Fx.observe(stream, (records) => {
      batches.push(records);
    }).pipe(Effect.forkScoped({ startImmediately: true }));

    return { batches, stop: Fiber.interrupt(fiber) };
  });
}

it("preserves mutation batches and independently releases overlapping subtrees", async () => {
  const parent = document.createElement("div");
  const child = document.createElement("span");
  parent.append(child);

  await Effect.gen(function* () {
    const subtree = yield* listen(parent, { attributes: true, subtree: true });
    const titles = yield* listen(child, { attributeFilter: ["title"] });

    child.title = "First";
    child.hidden = true;

    yield* Effect.promise(() => vi.waitFor(() => expect(titles.batches).toHaveLength(1)));

    expect(subtree.batches).toHaveLength(1);
    expect(subtree.batches[0].map((record) => record.attributeName)).toEqual(["title", "hidden"]);
    expect(titles.batches[0]).toHaveLength(1);
    expect(titles.batches[0][0].target).toBe(child);

    yield* subtree.stop;

    child.title = "Second";
    yield* Effect.promise(() => vi.waitFor(() => expect(titles.batches).toHaveLength(2)));

    expect(subtree.batches).toHaveLength(1);
  }).pipe(Effect.scoped, Effect.runPromise);
});

it("reports invalid mutation options without leaving a pending subscription", async () => {
  const invalid = MutationObserver.observe(document.body, {});

  await expect(Effect.runPromise(Fx.drain(invalid))).rejects.toThrow();
});
