import * as Fx from "@typed/fx/Fx";
import { Context, Effect, Layer } from "effect";

/**
 * Shares native intersection observers across an application.
 *
 * @since 1.0.0
 * @category Services
 */
export class IntersectionObserver extends Context.Service<
  IntersectionObserver,
  {
    readonly observe: (
      element: Element,
      options?: IntersectionObserverInit,
    ) => Fx.Fx<IntersectionObserverEntry>;
  }
>()("@typed/ui/IntersectionObserver") {}

interface Target {
  readonly subscribers: Set<Fx.Emit<IntersectionObserverEntry>>;
  latest?: IntersectionObserverEntry;
}

function thresholdsOf({ threshold = 0 }: IntersectionObserverInit) {
  if (typeof threshold === "number") return [threshold];
  if (threshold.length === 0) return [0];

  return threshold.toSorted((a, b) => a - b);
}

function createGroup(options: IntersectionObserverInit, thresholds: number[]) {
  const targets = new Map<Element, Target>();

  const observer = new globalThis.IntersectionObserver((entries) => {
    for (const entry of entries) {
      const target = targets.get(entry.target);
      if (!target) continue;

      target.latest = entry;

      for (const subscriber of target.subscribers) {
        subscriber.succeed(entry);
      }
    }
  }, options);

  const { root = null, rootMargin = "0px", scrollMargin = "0px" } = options;

  function matches(config: IntersectionObserverInit, candidateThresholds: number[]) {
    if (root !== (config.root ?? null)) return false;
    if (rootMargin !== (config.rootMargin ?? "0px")) return false;
    if (scrollMargin !== (config.scrollMargin ?? "0px")) return false;

    return (
      candidateThresholds.length === thresholds.length &&
      candidateThresholds.every((value, index) => value === thresholds[index])
    );
  }

  function getTarget(element: Element) {
    const existing = targets.get(element);
    if (existing) return existing;

    const target: Target = { subscribers: new Set() };

    observer.observe(element);
    targets.set(element, target);

    return target;
  }

  return { observer, targets, matches, getTarget };
}

const make = Effect.gen(function* () {
  const groups = new Set<ReturnType<typeof createGroup>>();

  function disconnectAll() {
    for (const group of groups) {
      group.observer.disconnect();
    }

    groups.clear();
  }

  yield* Effect.addFinalizer(() => Effect.sync(disconnectAll));

  function getGroup(options: IntersectionObserverInit) {
    const thresholds = thresholdsOf(options);

    for (const group of groups) {
      if (group.matches(options, thresholds)) return group;
    }

    const group = createGroup(options, thresholds);
    groups.add(group);

    return group;
  }

  function subscribe(
    element: Element,
    options: IntersectionObserverInit,
    emit: Fx.Emit<IntersectionObserverEntry>,
  ) {
    const group = getGroup(options);
    const { subscribers, latest } = group.getTarget(element);

    subscribers.add(emit);

    if (latest) {
      emit.succeed(latest);
    }

    return Effect.sync(() => {
      subscribers.delete(emit);
      if (subscribers.size > 0) return;

      group.observer.unobserve(element);
      group.targets.delete(element);
      if (group.targets.size > 0) return;

      group.observer.disconnect();
      groups.delete(group);
    });
  }

  function observe(element: Element, options: IntersectionObserverInit = {}) {
    return Fx.callback<IntersectionObserverEntry>((emit) => {
      try {
        return subscribe(element, options, emit);
      } catch (error) {
        emit.die(error);
      }
    });
  }

  return IntersectionObserver.of({ observe });
});

/**
 * Provides one native observer per active root, margin and threshold configuration.
 *
 * @since 1.0.0
 * @category Layers
 */
export const layer = Layer.effect(IntersectionObserver, make);

/**
 * Streams native entries for an element. New subscribers receive the latest
 * entry while the element is being observed with the same configuration.
 *
 * @since 1.0.0
 * @category Observation
 */
export const observe = (
  element: Element,
  options?: IntersectionObserverInit,
): Fx.Fx<IntersectionObserverEntry, never, IntersectionObserver> =>
  Fx.unwrap(Effect.map(IntersectionObserver, (service) => service.observe(element, options)));
