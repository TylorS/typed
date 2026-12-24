---
title: "MutationObserver"
summary: "Receive batches of DOM changes from a third-party widget or subtree."
section: "UI / Foundations"
kind: "reference"
order: 293
---

Use `MutationObserver.observe(node, options)` when another library owns the DOM changes. Each emission contains the records from one browser callback, so you can update the view once per batch.

```ts
import { Fx, RefSubject } from "@typed/fx";
import { component, html } from "@typed/template";
import * as MutationObserver from "@typed/ui/MutationObserver";

export const WidgetHost = component(function* () {
  const count = yield* RefSubject.make(0);

  const watch = (element: HTMLDivElement) =>
    MutationObserver.observe(element, { childList: true }).pipe(
      Fx.tap(() => RefSubject.set(count, element.childElementCount)),
    );

  return html`<div ref=${watch}></div><output>${count}</output>`;
});
```

The host starts empty. The observer reports changes after subscription and supplies no initial snapshot. Keep the output outside the observed subtree to avoid triggering another update.

Each subscription owns its native observer. Removing a ref disconnects only that subscription, even when other observers watch the same node or an overlapping subtree. No layer is required.
