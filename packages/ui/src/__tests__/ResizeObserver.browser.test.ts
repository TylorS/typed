import { Fx, RefSubject } from "@typed/fx";
import { DomRenderTemplate, html, render } from "@typed/template";
import { Effect } from "effect";
import { expect, it, vi } from "vitest";
import * as ResizeObserver from "../ResizeObserver.js";

it("updates a template ref's measurement when its parent resizes", async () => {
  const host = document.createElement("section");
  host.style.width = "120px";
  document.body.append(host);

  await Effect.gen(function* () {
    const width = yield* RefSubject.make(0);

    const measure = (element: HTMLDivElement) =>
      ResizeObserver.observe(element).pipe(
        Fx.map((entry) => entry.contentRect.width),
        Fx.tap((value) => RefSubject.set(width, value)),
      );

    const view = html`
      <div ref=${measure}></div>
      <output>${width}</output>
    `;

    yield* render(view, host).pipe(Fx.take(1), Fx.drain);

    const panel = host.querySelector("div");
    const output = host.querySelector("output")!;

    yield* Effect.promise(() => vi.waitFor(() => expect(output.textContent).toBe("120")));

    host.style.width = "240px";

    yield* Effect.promise(() => vi.waitFor(() => expect(output.textContent).toBe("240")));
    expect(host.querySelector("div")).toBe(panel);
  }).pipe(
    Effect.scoped,
    Effect.provide([DomRenderTemplate.using(document), ResizeObserver.layer]),
    Effect.ensuring(Effect.sync(() => host.remove())),
    Effect.runPromise,
  );
});
