import * as Fx from "@typed/fx/Fx";
import { Effect } from "effect";

/**
 * Emits each native batch of mutations as a single value.
 *
 * Each subscription owns its observer so overlapping subtrees and different
 * filters can be stopped independently. Invalid native options are defects.
 *
 * @since 1.0.0
 * @category Observation
 */
export function observe(
  target: Node,
  options: MutationObserverInit,
): Fx.Fx<ReadonlyArray<MutationRecord>> {
  return Fx.callback((emit) => {
    try {
      const observer = new globalThis.MutationObserver(emit.succeed);
      observer.observe(target, options);

      return Effect.sync(() => observer.disconnect());
    } catch (error) {
      emit.die(error);
    }
  });
}
