import type * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type { RefSubject } from "@typed/fx";
import { nativeOpenRef } from "./Dom/NativeOpen.js";

interface State {
  readonly open: boolean;
}

/** Native dialog synchronization mode.
 * @remarks
 * ## Why
 * The choice maps directly to `showModal()` or `show()` rather than simulating
 * modality in application code.
 * ## Ownership and lifetime
 * Options are inert and retain no resources.
 * @since 1.0.0
 * @category Native display options
 */
export interface Options {
  /** Whether opening uses the modal top layer; defaults to true.
   * @remarks
   * ## Why
   * Modal and non-modal dialogs have different focus, inertness, and dismissal
   * behavior owned by the browser.
   * ## Ownership and lifetime
   * The flag is read during synchronization and retains no resources.
   * @since 1.0.0
   * @category Native display options
   */
  readonly modal?: boolean;
}

/**
 * Creates a scoped ref that drives a real `HTMLDialogElement` from state.
 *
 * @remarks
 * ## Why
 *
 * The ref delegates open/close, top-layer placement, focus handling, and modal
 * inertness to `showModal()`, `show()`, and `close()`. It does not reproduce a
 * dialog with ordinary divs or synthetic events.
 *
 * ## Ownership and lifetime
 *
 * Applying the ref forks an observer in the current Effect Scope. Modal opening
 * waits for a detached host to connect; a newer state or Scope finalization cancels
 * that pending connection check. Hidden documents may defer the check until animation
 * frames resume. Finalization does not close state owned elsewhere or remove
 * the element. `Dialog.Content` handles native `cancel`, `close`, and `toggle`
 * events and composes exactly one hydration owner.
 *
 * @example
 * ```ts
 * import { Effect } from "effect"
 * import * as Dialog from "@typed/ui/Dialog"
 * import * as NativeDialog from "@typed/ui/NativeDialog"
 *
 * const program = Effect.gen(function* () {
 *   const state = yield* Dialog.makeState()
 *   return NativeDialog.ref(state, { modal: true })
 * })
 * ```
 *
 * @since 1.0.0
 * @category Native synchronization
 */
export function ref<T extends RefSubject.Computed<State, any, any>>(
  state: T,
  options: Options = {},
): (
  element: HTMLDialogElement,
) => Effect.Effect<void, Effect.Error<T>, Effect.Services<T> | Scope.Scope> {
  return nativeOpenRef(
    state,
    (element, open) => synchronize(element, open, options),
    options.modal !== false,
  );
}

function synchronize(element: HTMLDialogElement, open: boolean, options: Options): void {
  if (open) {
    if (element.open) return;
    if (options.modal === false) element.show();
    else element.showModal();
  } else if (element.open) {
    element.close();
  }
}
