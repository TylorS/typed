import * as Fx from "@typed/fx/Fx";
import { Context, Effect, Layer } from "effect";

/**
 * Shares element measurements across subscribers in an application.
 *
 * @since 1.0.0
 * @category Services
 */
export class ResizeObserver extends Context.Service<
  ResizeObserver,
  {
    readonly observe: (
      element: Element,
      options?: ResizeObserverOptions,
    ) => Fx.Fx<ResizeObserverEntry>;
  }
>()("@typed/ui/ResizeObserver") {}

interface Observation {
  readonly box: ResizeObserverBoxOptions;
  readonly subscribers: Set<Fx.Emit<ResizeObserverEntry>>;
  latest?: ResizeObserverEntry;
}

const make = Effect.gen(function* () {
  const observations = new WeakMap<Element, Observation>();

  const observer = new globalThis.ResizeObserver((entries) => {
    for (const entry of entries) {
      const observation = observations.get(entry.target);
      if (!observation) continue;

      observation.latest = entry;

      for (const subscriber of observation.subscribers) {
        subscriber.succeed(entry);
      }
    }
  });

  yield* Effect.addFinalizer(() => Effect.sync(() => observer.disconnect()));

  function observe(element: Element, options?: ResizeObserverOptions) {
    return Fx.callback<ResizeObserverEntry>((emit) => {
      const box = options?.box ?? "content-box";
      let observation = observations.get(element);

      if (!observation) {
        observer.observe(element, options);
        observation = { box, subscribers: new Set() };
        observations.set(element, observation);
      } else if (observation.box !== box) {
        // A second native observe call would replace the first subscriber's box.
        emit.die(
          new Error(`Element already observed with ${observation.box}, cannot observe with ${box}`),
        );
        return;
      }

      const { subscribers, latest } = observation;
      subscribers.add(emit);

      if (latest) {
        emit.succeed(latest);
      }

      return Effect.sync(() => {
        subscribers.delete(emit);
        if (subscribers.size > 0) return;

        observations.delete(element);
        observer.unobserve(element);
      });
    });
  }

  return ResizeObserver.of({ observe });
});

/**
 * Provide once at the browser application root. Its scope owns one native observer.
 *
 * @since 1.0.0
 * @category Layers
 */
export const layer = Layer.effect(ResizeObserver, make);

/**
 * Streams native entries for one element. Additional subscribers receive the most
 * recent entry and must use the same box while observation is active. A conflicting
 * box is a defect. The last unsubscribe stops observation of this element.
 *
 * @since 1.0.0
 * @category Observation
 */
export const observe = (
  element: Element,
  options?: ResizeObserverOptions,
): Fx.Fx<ResizeObserverEntry, never, ResizeObserver> =>
  Fx.unwrap(Effect.map(ResizeObserver, (service) => service.observe(element, options)));
