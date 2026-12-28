---
title: "Pointer"
summary: "Start a scoped drag, preview movement, and handle release or cancellation on one host."
section: "UI / Foundations"
kind: "reference"
order: 294
---

Use `Pointer.drag` when a primary pointer should control an interaction until release. Spread
`drag.props` on one element. The binding owns pointer capture and cleanup. You choose how to
interpret movement, where to put focus, and which native gestures to allow.

## Pan a scrollable strip

This strip waits for five pixels of travel before starting. It records the press coordinate
immediately and reads the scroll offset when the drag activates. Escape restores that offset.

```ts
import { Effect } from "effect";
import { component, html } from "@typed/template";
import { Pointer } from "@typed/ui";

export const Strip = component(function* () {
  const drag = yield* Pointer.drag({
    threshold: 5,
    start: ({ element, event }) => {
      element.focus();
      const x = event.clientX;
      return Effect.sync(() => ({ element, x, left: element.scrollLeft }));
    },
    move: (origin, { event }) =>
      Effect.sync(() => {
        origin.element.scrollLeft = origin.left + origin.x - event.clientX;
      }),
    cancel: (origin, reason) =>
      Effect.sync(() => {
        if (reason === "escape") origin.element.scrollLeft = origin.left;
      }),
  });

  return html`<div ...${drag.props} tabindex="0" role="region" aria-label="Timeline"
    style="overflow-x:auto; touch-action:pan-y; user-select:none;">
    <div style="width:200%;">January through December</div>
  </div>`;
});
```

Return `undefined` from `start` to decline a press. Returning an Effect delays its work until
activation. The default threshold is zero. Each activated gesture gets its own Scope, so a
finalizer registered in `start` also runs on interruption or unmount.

## Know when work finishes

- `drag.dragging` becomes true on activation. `drag.active` contains the value from a successful
  start. Releasing during startup interrupts it without calling `end` or `cancel`.
- Only one `move` runs at a time. While startup or a move is busy, the newest position replaces
  any pending one. Release frees capture immediately and clears `dragging`. The final position
  is processed before `end` runs. The gesture stays active through that work.
- Escape on the host, `pointercancel`, lost capture, loss of the primary button, or running
  `drag.cancel` interrupts unfinished movement. The cancellation callback receives the gesture
  and one of `"escape"`, `"pointercancel"`, `"lostpointercapture"`, `"buttons"`, or `"manual"`.

For a resizable pane, [WindowSplitter](/explore/ui-window-splitter) already combines dragging,
keyboard controls, and accessible range state. See the [Pointer API](/reference/modules/%40typed%2Fui%2FPointer)
for the full callback types.
