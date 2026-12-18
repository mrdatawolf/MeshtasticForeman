import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RADIO_RESPONSE_WINDOW_MS } from "./raw-probe.js";
import { RespondingTracker, type ConnectionFacts } from "./responding-tracker.js";

const ID = "dev-1";

describe("RespondingTracker", () => {
  let phase: ConnectionFacts["phase"];
  let shuttingDown: boolean;
  let checks: boolean[];
  let tracker: RespondingTracker;

  beforeEach(() => {
    vi.useFakeTimers();
    phase = "held";
    shuttingDown = false;
    checks = [];
    tracker = new RespondingTracker({
      getPhase: () => phase,
      isShuttingDown: () => shuttingDown,
      onCheck: (_id, notResponding) => checks.push(notResponding),
    });
  });

  afterEach(() => vi.useRealTimers());

  it("reports facts for a device with no connection yet", () => {
    phase = "released";
    expect(tracker.getFacts(ID)).toEqual({
      portHeld: false,
      phase: "released",
      lastFrameAt: null,
      framesThisConnection: 0,
      lastConfigRequestAt: null,
      unansweredSinceAt: null,
      configured: false,
    });
  });

  it("turns silent when a config request goes unanswered for the response window", () => {
    tracker.startConnection(ID);
    tracker.markConfigRequested(ID);
    expect(checks).toEqual([false]);
    vi.advanceTimersByTime(RADIO_RESPONSE_WINDOW_MS - 1);
    expect(tracker.isNotResponding(ID)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(tracker.isNotResponding(ID)).toBe(true);
    expect(checks).toEqual([false, true]);
  });

  it("a frame answers the request, stops the timer and counts the frame", () => {
    const stats = tracker.startConnection(ID);
    tracker.markConfigRequested(ID);
    tracker.recordFrame(ID, stats);
    expect(vi.getTimerCount()).toBe(0);
    expect(tracker.getFacts(ID)).toMatchObject({
      framesThisConnection: 1,
      unansweredSinceAt: null,
    });
    expect(checks).toEqual([false, false]);
  });

  it("a frame with nothing waiting does not re-check", () => {
    const stats = tracker.startConnection(ID);
    tracker.recordFrame(ID, stats);
    expect(checks).toEqual([]);
  });

  it("repeat requests do not move the start of the window", () => {
    tracker.startConnection(ID);
    tracker.markConfigRequested(ID);
    const first = tracker.getFacts(ID).unansweredSinceAt;
    vi.advanceTimersByTime(10_000);
    tracker.markConfigRequested(ID);
    expect(tracker.getFacts(ID).unansweredSinceAt).toBe(first);
    expect(checks).toEqual([false]);
  });

  it("a late frame from an old connection does not touch the new one", () => {
    const old = tracker.startConnection(ID);
    tracker.startConnection(ID);
    tracker.recordFrame(ID, old);
    expect(tracker.getFacts(ID).framesThisConnection).toBe(0);
  });

  it("ignores requests for a device with no connection", () => {
    tracker.markConfigRequested(ID);
    expect(checks).toEqual([]);
  });

  it("sets no timer while shutting down", () => {
    shuttingDown = true;
    tracker.startConnection(ID);
    tracker.markConfigRequested(ID);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stop and stopAll cancel timers", () => {
    tracker.startConnection("a");
    tracker.startConnection("b");
    tracker.markConfigRequested("a");
    tracker.markConfigRequested("b");
    tracker.stop("a");
    expect(vi.getTimerCount()).toBe(1);
    tracker.stopAll();
    expect(vi.getTimerCount()).toBe(0);
  });
});
