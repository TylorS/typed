import { Fx, type RefSubject } from "@typed/fx";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import type * as Scope from "effect/Scope";
import { whenConnected } from "./Refs.js";

/** @internal */
export function nativeOpenRef<Element extends HTMLElement, E, R>(
  state: RefSubject.Computed<{ readonly open: boolean }, E, R>,
  synchronize: (element: Element, open: boolean) => void,
  requiresConnection = true,
): (element: Element) => Effect.Effect<void, E, R | Scope.Scope> {
  return Effect.fn(function* (element) {
    let pending: Fiber.Fiber<void> | undefined;
    yield* Effect.forkScoped(
      Fx.observe(
        state,
        Effect.fn(function* ({ open }) {
          if (pending) {
            const previous = pending;
            pending = undefined;
            yield* Fiber.interrupt(previous);
          }
          // Connected transitions must finish before callers focus items or request close.
          if (open && requiresConnection && !element.isConnected) {
            pending = yield* Effect.forkScoped(
              Effect.andThen(
                whenConnected(element),
                Effect.sync(() => synchronize(element, true)),
              ),
            );
          } else {
            synchronize(element, open);
          }
        }),
      ),
    );
  });
}
