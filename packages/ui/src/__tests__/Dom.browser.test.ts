import { Fx, RefSubject } from "@typed/fx";
import { DomRenderTemplate, html, render } from "@typed/template";
import { Effect, Schema, Stream } from "effect";
import { expect, it, vi } from "vitest";
import * as Dom from "../Dom.js";

it("checks connection when the Effect runs and completes synchronously on a connected node", () => {
  const node = document.createTextNode("");
  const wait = Dom.whenConnected(node);
  document.body.append(node);
  try {
    Effect.runSync(wait);
  } finally {
    node.remove();
  }
});

it("cancels a pending ref when its Scope closes before connection", async () => {
  const button = document.createElement("button");
  const callback = vi.fn<(button: HTMLButtonElement) => void>();
  const frames = vi.spyOn(window, "requestAnimationFrame");
  try {
    await Effect.gen(function* () {
      yield* Dom.onConnected(callback)(button);
      yield* Effect.promise(() => vi.waitFor(() => expect(frames).toHaveBeenCalled()));
    }).pipe(Effect.scoped, Effect.runPromise);
    document.body.append(button);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(callback).not.toHaveBeenCalled();
  } finally {
    frames.mockRestore();
    button.remove();
  }
});

it("lets hydration finish before running a scoped connected ref once", async () => {
  const root = document.createElement("div");
  const calls: string[] = [];
  try {
    await Effect.gen(function* () {
      const state = yield* RefSubject.hydrate(Schema.String, "ready");
      const ref = Dom.onConnected((button: HTMLButtonElement) => {
        calls.push(button.isConnected ? button.title : "detached");
        return Effect.addFinalizer(() => Effect.sync(() => calls.push("released")));
      });
      const props = Dom.mergeProps({ ref }, { ref: state });
      yield* render(html`<button ...${props} title=${state}></button>`, root).pipe(
        Fx.take(1),
        Fx.drain,
      );
      expect(root.querySelector("button")?.title).toBe("ready");
      expect(calls).toEqual([]);
      document.body.append(root);
      yield* Effect.promise(() => vi.waitFor(() => expect(calls).toEqual(["ready"])));
      root.remove();
      document.body.append(root);
    }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise);
    expect(calls).toEqual(["ready", "released"]);
  } finally {
    root.remove();
  }
});

it("runs ordinary, Stream and Fx callbacks in the ref Scope", async () => {
  const calls: string[] = [];
  await Effect.gen(function* () {
    const state = yield* RefSubject.make("fx");
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* Dom.onConnected((node: HTMLElement) => {
          calls.push(node.localName);
        })(document.body);
        yield* Dom.onConnected(() => Stream.fromEffect(Effect.sync(() => calls.push("stream"))))(
          document.body,
        );
        yield* Dom.onConnected(() =>
          Fx.tap(state, (value) => Effect.sync(() => calls.push(value))),
        )(document.body);
        yield* Effect.promise(() => vi.waitFor(() => expect(calls).toHaveLength(3)));
        expect(yield* state.subscriberCount).toBe(1);
      }),
    );
    expect(yield* state.subscriberCount).toBe(0);
  }).pipe(Effect.scoped, Effect.runPromise);
  expect(calls.sort()).toEqual(["body", "fx", "stream"]);
});
