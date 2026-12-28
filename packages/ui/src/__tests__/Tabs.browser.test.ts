import { Effect } from "effect";
import { Fx, RefSubject } from "@typed/fx";
import { DomRenderTemplate, render } from "@typed/template";
import { assert, describe, it } from "vitest";
import * as Tabs from "../Tabs.js";

class Layout extends RefSubject.Service<Layout, { selected: string; title: string }>()(
  "test/TabsLayout",
) {}

describe("typed/ui/Tabs in browsers", () => {
  it("uses a layout service for selection and releases registrations and subscriptions", () =>
    Effect.gen(function* () {
      document.body.replaceChildren();
      const collection = yield* Tabs.makeCollection();
      const state = RefSubject.transformEffect(
        Layout,
        ({ selected }) =>
          Effect.succeed<Tabs.State>({
            selectedId: selected,
            activeId: selected,
            activationMode: "automatic",
            orientation: "horizontal",
            loop: true,
            rtl: false,
            virtualFocus: false,
          }),
        (layout, next) => Effect.succeed({ ...layout, selected: next.selectedId }),
      );
      yield* Effect.scoped(
        Effect.gen(function* () {
          const mounted: HTMLDivElement[] = [];
          const list = Tabs.List({
            state,
            collection,
            ref: (element: HTMLDivElement) => {
              mounted.push(element);
            },
            content: ["one", "two"].map((id) =>
              Tabs.Tab({ state, collection, id, panelId: "body-" + id, content: id }),
            ),
          });
          yield* render(list, document.body).pipe(Fx.take(1), Fx.drain);
          assert.lengthOf(mounted, 1);
          assert.lengthOf(yield* collection, 2);
          assert.isAbove(yield* Layout.subscriberCount, 0);
          const one = document.querySelector<HTMLButtonElement>("#one")!;
          const two = document.querySelector<HTMLButtonElement>("#two")!;
          one.focus();
          one.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
          yield* Effect.sleep(0);
          assert.deepEqual(yield* Layout, { selected: "two", title: "Layout" });
          assert.strictEqual(document.activeElement, two);
          assert.strictEqual(two.tabIndex, 0);
          assert.strictEqual(one.tabIndex, -1);
          assert.strictEqual(two.getAttribute("aria-selected"), "true");
        }),
      );
      assert.lengthOf(yield* collection, 0);
      assert.strictEqual(yield* Layout.subscriberCount, 0);
    }).pipe(
      Effect.provide([
        Layout.make({ selected: "one", title: "Layout" }),
        DomRenderTemplate.using(document),
      ]),
      Effect.scoped,
      Effect.runPromise,
    ));

  it("calls the caller's ref once when registering a tab", async () => {
    document.body.replaceChildren();
    await Effect.gen(function* () {
      const state = yield* Tabs.makeState({ selectedId: "one" });
      const collection = yield* Tabs.makeCollection();
      const mounted: HTMLButtonElement[] = [];
      const tab = Tabs.Tab({
        state,
        collection,
        id: "one",
        panelId: "one-panel",
        content: "One",
        ref: (element: HTMLButtonElement) => {
          mounted.push(element);
        },
      });
      yield* render(Tabs.List({ state, collection, content: tab }), document.body).pipe(
        Fx.take(1),
        Fx.collectAll,
      );
      assert.strictEqual(mounted.length, 1);
      assert.strictEqual(mounted[0], document.querySelector("#one"));
    }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise);
  });

  it("automatically selects the next enabled tab and transfers focus", async () => {
    document.body.replaceChildren();
    await Effect.gen(function* () {
      const state = yield* Tabs.makeState({ selectedId: "one" });
      const collection = yield* Tabs.makeCollection();
      yield* render(
        Tabs.List({
          state,
          collection,
          content: [
            Tabs.Tab({ state, collection, id: "one", panelId: "one-panel", content: "One" }),
            Tabs.Tab({
              state,
              collection,
              id: "two",
              panelId: "two-panel",
              disabled: true,
              content: "Two",
            }),
            Tabs.Tab({ state, collection, id: "three", panelId: "three-panel", content: "Three" }),
          ],
        }),
        document.body,
      ).pipe(Fx.take(1), Fx.collectAll);

      const one = document.querySelector("#one") as HTMLButtonElement;
      const three = document.querySelector("#three") as HTMLButtonElement;
      one.focus();
      one.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      yield* Effect.sleep(0);

      assert.strictEqual((yield* state).activeId, "three");
      assert.strictEqual((yield* state).selectedId, "three");
      assert.strictEqual(document.activeElement, three);

      three.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
      yield* Effect.sleep(0);
      assert.strictEqual((yield* state).activeId, "one");
      assert.strictEqual((yield* state).selectedId, "one");
      assert.strictEqual(document.activeElement, one);
    }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise);
  });

  it("keeps manual activation separate from focus movement", async () => {
    document.body.replaceChildren();
    await Effect.gen(function* () {
      const state = yield* Tabs.makeState({ selectedId: "one", activationMode: "manual" });
      const collection = yield* Tabs.makeCollection();
      yield* render(
        Tabs.List({
          state,
          collection,
          content: [
            Tabs.Tab({ state, collection, id: "one", panelId: "one-panel", content: "One" }),
            Tabs.Tab({ state, collection, id: "two", panelId: "two-panel", content: "Two" }),
          ],
        }),
        document.body,
      ).pipe(Fx.take(1), Fx.collectAll);

      const one = document.querySelector("#one") as HTMLButtonElement;
      const two = document.querySelector("#two") as HTMLButtonElement;
      one.focus();
      one.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      yield* Effect.sleep(0);

      assert.strictEqual((yield* state).activeId, "two");
      assert.strictEqual((yield* state).selectedId, "one");
      assert.strictEqual(document.activeElement, two);

      two.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      yield* Effect.sleep(0);
      assert.strictEqual((yield* state).selectedId, "two");
    }).pipe(Effect.provide(DomRenderTemplate.using(document)), Effect.scoped, Effect.runPromise);
  });
});
