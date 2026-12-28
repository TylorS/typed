import { RefSubject } from "@typed/fx";
import { composeRefs, type ComposedRef } from "./Refs.js";

export type WithHydration<State, Ref> =
  State extends RefSubject.HydrationRef<infer E, infer R>
    ? Ref extends undefined
      ? RefSubject.HydrationRef<E, R>
      : ComposedRef<RefSubject.HydrationRef<E, R>, Ref>
    : Ref;

export function hydrationRef<
  Options extends { readonly state: RefSubject.Any },
  Ref extends ((element: never) => unknown) | undefined = undefined,
>(options: Options, ref?: Ref): WithHydration<Options["state"], Ref>;
export function hydrationRef(
  options: { readonly state: unknown },
  ref?: (element: never) => unknown,
) {
  if (!RefSubject.isHydrationRef(options.state)) return ref;
  return ref === undefined ? options.state : composeRefs(options.state, ref);
}
