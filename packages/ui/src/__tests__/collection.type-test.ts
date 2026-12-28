import type { Option } from "effect";
import { RefSubject } from "@typed/fx";
import { expectTypeOf } from "vitest";
import { Collection } from "../index.js";

declare const buttons: RefSubject.RefSubject<
  Collection.State<string, HTMLButtonElement>,
  "read",
  "workspace"
>;
const local = RefSubject.map(buttons, (items) => items.filter((item) => item.value === "panel"));
type Button = RefSubject.Computed<Option.Option<HTMLButtonElement>, "read", "workspace">;
expectTypeOf(Collection.element(buttons, "tab")).toEqualTypeOf<Button>();
expectTypeOf(Collection.element(local, "tab")).toEqualTypeOf<Button>();
