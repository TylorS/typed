import { Fx, RefSubject, Subject } from "@typed/fx";
import { EventHandler } from "@typed/template";
import { Effect, Fiber, Option, type Scope } from "effect";
import { currentTarget } from "./Dom/Events.js";

/** Native input with the host retained across asynchronous work.
 * @since 1.0.0
 * @category Dragging
 */
export interface Input<Element extends HTMLElement = HTMLElement> {
  readonly element: Element;
  readonly event: PointerEvent;
}

/** Why an initialized drag ended without a drop.
 * @since 1.0.0
 * @category Dragging
 */
export type CancelReason = "escape" | "pointercancel" | "lostpointercapture" | "buttons" | "manual";

/** Callbacks run in the gesture Scope, including work acquired by start.
 * @since 1.0.0
 * @category Dragging
 */
export interface DragOptions<A, E = never, R = never, Element extends HTMLElement = HTMLElement> {
  /** Minimum distance in CSS pixels before capture. Defaults to zero. */
  readonly threshold?: number;
  /** Called on press. Return undefined to decline, or a lazy Effect to run on activation. */
  readonly start: (input: Input<Element>) => Effect.Effect<A, E, R | Scope.Scope> | undefined;
  /** Moves are serialized. Only the latest pending position is retained. */
  readonly move?: (gesture: A, input: Input<Element>) => Effect.Effect<unknown, E, R | Scope.Scope>;
  /** Runs after the release position has been processed. */
  readonly end?: (gesture: A, input: Input<Element>) => Effect.Effect<unknown, E, R | Scope.Scope>;
  /** Runs for explicit cancellation after start succeeds. Use finalizers for unconditional cleanup. */
  readonly cancel?: (
    gesture: A,
    reason: CancelReason,
  ) => Effect.Effect<unknown, E, R | Scope.Scope>;
}

/** Spread these props on one host. Compose the ref when adding another owner.
 * @since 1.0.0
 * @category Dragging
 */
export interface DragProps<Element extends HTMLElement = HTMLElement, E = never, R = never> {
  readonly ref: (element: Element) => Effect.Effect<void, never, Scope.Scope>;
  readonly onpointerdown: EventHandler.EventHandler<PointerEvent, E, R>;
  readonly onpointermove: EventHandler.EventHandler<PointerEvent>;
  readonly onpointerup: EventHandler.EventHandler<PointerEvent>;
  readonly onpointercancel: EventHandler.EventHandler<PointerEvent>;
  readonly onlostpointercapture: EventHandler.EventHandler<PointerEvent>;
  readonly onkeydown: EventHandler.EventHandler<KeyboardEvent>;
}

/** One drag binding and its observable state.
 * @since 1.0.0
 * @category Dragging
 */
export interface Drag<A, E = never, R = never, Element extends HTMLElement = HTMLElement> {
  readonly props: DragProps<Element, E, R>;
  /** Initialized gesture, retained until the last move and end finish. */
  readonly active: RefSubject.Computed<Option.Option<A>>;
  /** True from activation to physical release, including asynchronous startup. */
  readonly dragging: RefSubject.Computed<boolean>;
  readonly cancel: Effect.Effect<void>;
}

/**
 * Creates a scoped primary-pointer drag for one host.
 *
 * @remarks
 * A press below the threshold preserves ordinary clicks. Activation captures
 * the pointer and starts a fresh Scope. Releasing during startup interrupts
 * it. Later releases drain the last movement before committing. Escape on
 * the host, capture loss and cancellation interrupt unfinished work.
 * The caller controls focus, default prevention and touch-action styling.
 *
 * @example
 * ```ts
 * import { Pointer } from "@typed/ui"
 * import { Effect } from "effect"
 * const resize = Pointer.drag({
 *   start: ({ event }) => Effect.succeed(event.clientX),
 *   move: (x, { event }) => Effect.log(event.clientX - x),
 * })
 * ```
 * @since 1.0.0
 * @category Dragging
 */
export function drag<A, E = never, R = never, Element extends HTMLElement = HTMLElement>(
  options: DragOptions<A, E, R, Element>,
): Effect.Effect<Drag<A, E, Exclude<R, Scope.Scope>, Element>, never, Scope.Scope> {
  const threshold = options.threshold ?? 0;
  if (!Number.isFinite(threshold) || threshold < 0) throw new RangeError("Invalid drag threshold");

  return Effect.gen(function* () {
    const idle = { dragging: false, active: Option.none<A>() };
    const state = yield* RefSubject.make(idle);
    type Press = Input<Element> & { fiber: Fiber.Fiber<unknown, unknown> };
    type Running = Press & {
      moves: Subject.Subject<PointerEvent>;
      phase: "starting" | "moving" | "draining" | "ending";
      reason?: CancelReason;
    };
    let current: Press | Running | undefined;

    function release(session: Running) {
      const { element, event } = session;
      if (element.hasPointerCapture(event.pointerId))
        element.releasePointerCapture(event.pointerId);
    }

    function stop(reason?: CancelReason) {
      return Effect.withFiber((fiber) => {
        const session = current;
        if (!session) return Effect.void;
        if ("moves" in session) {
          if (reason && session.phase === "ending") return Effect.void;
          if (session.phase === "starting" || session.phase === "moving") release(session);
          session.phase = "ending";
          session.reason = reason;
        }
        return session.fiber === fiber ? Effect.interrupt : Fiber.interrupt(session.fiber);
      });
    }

    function activate(
      press: Press,
      start: Effect.Effect<A, E, R | Scope.Scope>,
      first?: PointerEvent,
    ) {
      return Effect.scoped(
        Effect.gen(function* () {
          const moves = yield* Effect.orDie(Subject.make<PointerEvent>(1));
          const session: Running = { ...press, moves, phase: "starting" };
          current = session;
          const { element, event } = press;
          element.setPointerCapture(event.pointerId);
          if (first) yield* moves.onSuccess(first);
          yield* RefSubject.set(state, { dragging: true, active: Option.none() });
          const gesture = yield* start;
          session.phase = "moving";
          yield* consume(session, gesture).pipe(
            Effect.onInterrupt(() => {
              const { reason } = session;
              if (!reason || !options.cancel) return Effect.void;
              const cancel = options.cancel;
              return Effect.gen(function* () {
                yield* RefSubject.set(state, { dragging: false, active: Option.some(gesture) });
                yield* cancel(gesture, reason);
              });
            }),
          );
        }),
      );
    }

    const consume = Effect.fnUntraced(function* (session: Running, gesture: A) {
      const { element, moves } = session;
      yield* RefSubject.set(state, { dragging: true, active: Option.some(gesture) });
      // Waiting for the next distinct publication lets synchronous moves run
      // inline. While a move suspends, replay retains only the newest event.
      let previous = session.event;
      const next = Fx.first(Fx.filter(moves, (value) => value !== previous));
      while (true) {
        const position = yield* next;
        if (Option.isNone(position)) return;
        const event = position.value;
        const input = { element, event };
        const up = event.type === "pointerup";
        const changed = event.clientX !== previous.clientX || event.clientY !== previous.clientY;
        if (options.move && (!up || changed)) yield* options.move(gesture, input);
        if (up) {
          session.phase = "ending";
          if (options.end) yield* options.end(gesture, input);
          return;
        }
        previous = event;
      }
    });

    // Before capture, even a single move may leave a narrow handle.
    function waitForThreshold({ element, event }: Press) {
      return Effect.callback<PointerEvent | undefined>((resume) => {
        const document = element.ownerDocument;
        const controller = new AbortController();
        const listen = (next: PointerEvent) => {
          if (next.pointerId !== event.pointerId) return;
          const moving = next.type === "pointermove" && (next.buttons & 1) !== 0;
          if (
            moving &&
            Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) < threshold
          )
            return;
          controller.abort();
          resume(Effect.succeed(moving ? next : undefined));
        };
        for (const name of [
          "pointermove",
          "pointerup",
          "pointercancel",
          "lostpointercapture",
        ] as const) {
          document.addEventListener(name, listen, { signal: controller.signal });
        }
        return Effect.sync(() => controller.abort());
      });
    }

    const down = EventHandler.make((event: PointerEvent) => {
      const element = currentTarget<Element>(event);
      return Effect.suspend(() => {
        if (current || !event.isPrimary || event.button !== 0) return Effect.void;
        const start = options.start({ element, event });
        if (!start) return Effect.void;
        return Effect.gen(function* () {
          const press = { element, event, fiber: yield* Effect.fiber };
          current = press;
          if (threshold === 0) return yield* activate(press, start);
          const first = yield* waitForThreshold(press);
          if (first) yield* activate(press, start, first);
        }).pipe(
          Effect.ensuring(
            Effect.suspend(() => {
              const session = current;
              current = undefined;
              if (!session || !("moves" in session)) return Effect.void;
              if (session.phase === "starting" || session.phase === "moving") release(session);
              return RefSubject.set(state, idle);
            }),
          ),
        );
      });
    });

    const update = EventHandler.make((event: PointerEvent) =>
      Effect.suspend(() => {
        const press = current;
        if (!press || !("moves" in press) || event.pointerId !== press.event.pointerId)
          return Effect.void;
        if (press.phase === "ending" || press.phase === "draining") return Effect.void;
        if (event.type === "pointercancel") return stop("pointercancel");
        if (event.type === "lostpointercapture") return stop("lostpointercapture");
        if (event.type === "pointerup") {
          if (press.phase === "starting") return stop();
          press.phase = "draining";
          release(press);
          return Effect.gen(function* () {
            yield* RefSubject.update(state, ({ active }) => ({ dragging: false, active }));
            yield* press.moves.onSuccess(event);
          });
        }
        if ((event.buttons & 1) === 0) return stop("buttons");
        return press.moves.onSuccess(event);
      }),
    );

    yield* Effect.addFinalizer(() => stop());
    return {
      active: RefSubject.map(state, (value) => value.active),
      dragging: RefSubject.map(state, (value) => value.dragging),
      cancel: stop("manual"),
      props: {
        ref: (element: Element) =>
          Effect.addFinalizer(() => (current?.element === element ? stop() : Effect.void)),
        onpointerdown: down,
        onpointermove: update,
        onpointerup: update,
        onpointercancel: update,
        onlostpointercapture: update,
        onkeydown: EventHandler.make((event: KeyboardEvent) => {
          if (event.key === "Escape") return stop("escape");
        }),
      },
    };
  });
}
