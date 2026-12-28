import { Fx } from "@typed/fx";
import { Deferred, Effect, Exit, Fiber, Option, Scope } from "effect";
import { assert, it } from "vitest";
import * as Collection from "../Collection.js";
import * as Composite from "../Composite.js";
import * as Dom from "../Dom.js";

it.each(["replace", "unregister", "blur", "dispose"])(
  "follows only the current focus target during %s",
  (action) =>
    Effect.gen(function* () {
      const root = document.createElement("div");
      root.tabIndex = -1;
      const outside = document.createElement("button");
      document.body.replaceChildren(root, outside);
      root.focus();

      const buttons = yield* Collection.makeState<string, HTMLButtonElement>();
      const target = Collection.element(buttons, "selected");
      const attach = Collection.ref(buttons, { id: "selected" });
      const stale = document.createElement("button");
      const replacement = document.createElement("button");
      const oldScope = yield* Scope.make();
      yield* attach(stale).pipe(Scope.provide(oldScope));

      const waiting = yield* Deferred.make<void>();
      const restored = Fx.switchMap(
        target,
        Option.match({
          onNone: () => Fx.empty,
          onSome: (button) =>
            Fx.fromEffect(
              Effect.gen(function* () {
                yield* Deferred.succeed(waiting, undefined);
                yield* Dom.whenConnected(button);
                if (document.activeElement === root) yield* Composite.focusElement(button);
              }),
            ),
        }),
      );
      const request = yield* Effect.forkScoped(Fx.first(restored));
      yield* Deferred.await(waiting);
      if (action === "dispose") yield* Fiber.interrupt(request);
      if (action === "blur") outside.focus();
      if (action !== "unregister") yield* attach(replacement);
      yield* Scope.close(oldScope, Exit.void);
      root.append(stale, replacement);
      yield* Effect.promise(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
      );
      if (action === "unregister") yield* Fiber.interrupt(request);
      if (action === "replace" || action === "blur") {
        yield* Fiber.join(request);
        assert.strictEqual(document.activeElement, action === "replace" ? replacement : outside);
      } else {
        assert.strictEqual(document.activeElement, root);
      }
      assert.strictEqual(yield* buttons.subscriberCount, 0);
    }).pipe(Effect.scoped, Effect.runPromise),
);
