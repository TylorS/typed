import { Effect } from "effect";
import { expectTypeOf } from "vitest";
import { RefSubject } from "@typed/fx";

type Layout = { readonly selection: string };
class CurrentLayout extends RefSubject.Service<CurrentLayout, Layout, "source">()("type/Layout") {}
declare const get: (layout: Layout) => Effect.Effect<number, "read", "reader">;
declare const set: (layout: Layout, value: number) => Effect.Effect<Layout, "write", "writer">;

type View = RefSubject.RefSubject<
  number,
  "source" | "read" | "write",
  CurrentLayout | "reader" | "writer"
>;
expectTypeOf(RefSubject.transformEffect(CurrentLayout, get, set)).toEqualTypeOf<View>();
expectTypeOf(CurrentLayout.pipe(RefSubject.transformEffect(get, set))).toEqualTypeOf<View>();

expectTypeOf<typeof CurrentLayout>().toExtend<RefSubject.Any<Layout>>();
expectTypeOf<RefSubject.RefSubject<Layout>>().toExtend<RefSubject.Any<Layout>>();
expectTypeOf<View>().toExtend<RefSubject.Any<number>>();
expectTypeOf<View>().not.toExtend<RefSubject.Any<Layout>>();

function read<T extends RefSubject.Any<number>>(state: T) {
  const current = Effect.gen(function* () {
    return yield* state;
  });
  return current satisfies Effect.Effect<number, Effect.Error<T>, Effect.Services<T>>;
}

declare const plain: RefSubject.RefSubject<number>;
expectTypeOf(read(plain)).toEqualTypeOf<Effect.Effect<number>>();
expectTypeOf(plain.pipe(RefSubject.update((value) => value + 1))).toEqualTypeOf<
  Effect.Effect<number>
>();
// @ts-expect-error The ref determines the value type, even for replacement writes.
void RefSubject.set(plain, "wrong");
// @ts-expect-error A modifier must return a valid replacement as its second element.
void RefSubject.modify(plain, (value) => [value, "wrong"] as const);
expectTypeOf(read(RefSubject.transformEffect(CurrentLayout, get, set))).toEqualTypeOf<
  Effect.Effect<number, "source" | "read" | "write", CurrentLayout | "reader" | "writer">
>();

function operations<Options extends { readonly state: RefSubject.Any<Layout> }>(
  options: Readonly<Options>,
) {
  return {
    read: Effect.gen(function* () {
      return yield* options.state;
    }),
    map: RefSubject.map(options.state, (current) => current.selection),
    mapEffect: RefSubject.mapEffect(options.state, get),
    set: RefSubject.set(options.state, { selection: "b" }),
    update: RefSubject.update(options.state, () => ({ selection: "c" })),
    updateEffect: RefSubject.updateEffect(options.state, (current) => set(current, 2)),
    modify: RefSubject.modify(options.state, (current) => [current.selection, current] as const),
    modifyEffect: RefSubject.modifyEffect(options.state, modify),
    runUpdates: RefSubject.runUpdates(options.state, ({ get }) => get),
    interrupted: RefSubject.runUpdates(options.state, ({ get }) => get, { onInterrupt: get }),
    reset: RefSubject.reset(options.state),
  };
}

declare const modify: (
  layout: Layout,
) => Effect.Effect<readonly [string, Layout], "write", "writer">;
type Output<A, E = never, R = never> = Effect.Effect<A, "source" | E, CurrentLayout | R>;
expectTypeOf(operations({ state: CurrentLayout })).toEqualTypeOf<{
  read: Output<Layout>;
  map: RefSubject.Computed<string, "source", CurrentLayout>;
  mapEffect: RefSubject.Computed<number, "source" | "read", CurrentLayout | "reader">;
  set: Output<Layout>;
  update: Output<Layout>;
  updateEffect: Output<Layout, "write", "writer">;
  modify: Output<string>;
  modifyEffect: Output<string, "write", "writer">;
  runUpdates: Output<Layout>;
  interrupted: Output<Layout, "read", "reader">;
  reset: Output<import("effect/Option").Option<Layout>>;
}>();
