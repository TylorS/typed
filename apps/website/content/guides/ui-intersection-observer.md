---
title: "IntersectionObserver"
summary: "Track when an element enters or leaves a viewport or scroll container."
section: "UI / Foundations"
kind: "reference"
order: 292
---

Provide `IntersectionObserver.layer` once alongside the browser renderer. Each template ref can then observe its own element. For example, this panel reports whether at least half its area intersects the viewport.

```ts
import { Fx, RefSubject } from "@typed/fx";
import { component, html } from "@typed/template";
import * as IntersectionObserver from "@typed/ui/IntersectionObserver";

export const Panel = component(function* () {
  const status = yield* RefSubject.make("Waiting for layout");

  const track = (element: HTMLElement) =>
    IntersectionObserver.observe(element, { threshold: 0.5 }).pipe(
      Fx.map((entry) => entry.intersectionRatio >= 0.5),
      Fx.tap((visible) => RefSubject.set(status, visible ? "In view" : "Mostly outside")),
    );

  return html`<section ref=${track}>Panel</section><output>${status}</output>`;
});
```

The browser reports an initial entry and subsequent threshold crossings. Use `entry.isIntersecting` for a simple in-or-out check. Thresholds control when notifications arrive.

The layer shares a native observer across elements with the same root, margin strings and thresholds. A second subscriber to an active element receives its latest entry immediately. Removing the last subscriber for a configuration disconnects that observer. Closing the layer releases all remaining observers.
