// Tracks whether each radio answers what the daemon asks it (CONTRACT-013
// "Radio responding" check): frame counts per connection, config requests still
// waiting on a frame, and a timer for the moment an unanswered request turns the
// radio "silent". DeviceManager re-emits device status when told the state may
// have changed.
import { radioState } from "./radio-state.js";
import { RADIO_RESPONSE_WINDOW_MS } from "./raw-probe.js";

/** What the daemon knows about a device's latest connection (CONTRACT-013). */
export interface ConnectionFacts {
  portHeld: boolean;
  phase: "held" | "connecting" | "backoff" | "released";
  lastFrameAt: string | null;
  framesThisConnection: number;
  lastConfigRequestAt: string | null;
  /** The first config request with no frame since. Repeat requests do not move it. */
  unansweredSinceAt: string | null;
  configured: boolean;
}

/** Per-connection counters. A new connection gets a new object, so late frames cannot touch it. */
export interface ConnectionStats {
  lastFrameMs: number | null;
  frames: number;
  lastConfigRequestMs: number | null;
  unansweredSinceMs: number | null;
  configured: boolean;
}

interface RespondingTrackerDeps {
  /** Where the device's connection is right now. */
  getPhase(deviceId: string): ConnectionFacts["phase"];
  isShuttingDown(): boolean;
  /** Called after each check with the current answer; the caller decides if it changed. */
  onCheck(deviceId: string, notResponding: boolean): void;
}

export class RespondingTracker {
  /** Stats for each device's latest connection. Kept after it ends, for diagnostics. */
  private stats = new Map<string, ConnectionStats>();
  /** One per device with an unanswered request. Fires when its response window ends. */
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly deps: RespondingTrackerDeps) {}

  /** Fresh counters for a new connection, replacing the previous connection's. */
  startConnection(deviceId: string): ConnectionStats {
    const stats: ConnectionStats = {
      lastFrameMs: null,
      frames: 0,
      lastConfigRequestMs: null,
      unansweredSinceMs: null,
      configured: false,
    };
    this.stats.set(deviceId, stats);
    return stats;
  }

  /** Any frame from the radio answers every request still waiting. */
  recordFrame(deviceId: string, stats: ConnectionStats): void {
    const hadUnansweredRequest = stats.unansweredSinceMs !== null;
    stats.lastFrameMs = Date.now();
    stats.unansweredSinceMs = null;
    stats.frames += 1;
    if (hadUnansweredRequest) this.sync(deviceId);
  }

  /**
   * Records a config request. Uses the device's latest connection unless given the
   * stats of a specific one. Only the first unanswered request opens the window.
   */
  markConfigRequested(
    deviceId: string,
    stats: ConnectionStats | undefined = this.stats.get(deviceId),
  ): void {
    if (!stats) return;
    stats.lastConfigRequestMs = Date.now();
    stats.configured = false;
    if (stats.unansweredSinceMs !== null) return;
    stats.unansweredSinceMs = stats.lastConfigRequestMs;
    this.sync(deviceId);
  }

  getFacts(deviceId: string): ConnectionFacts {
    const stats = this.stats.get(deviceId);
    const phase = this.deps.getPhase(deviceId);
    const toIso = (ms: number | null | undefined) =>
      ms == null ? null : new Date(ms).toISOString();
    return {
      portHeld: phase === "held",
      phase,
      lastFrameAt: toIso(stats?.lastFrameMs),
      framesThisConnection: stats?.frames ?? 0,
      lastConfigRequestAt: toIso(stats?.lastConfigRequestMs),
      unansweredSinceAt: toIso(stats?.unansweredSinceMs),
      configured: stats?.configured ?? false,
    };
  }

  /** Whether the radio fails the Radio responding check right now (CONTRACT-013). */
  isNotResponding(deviceId: string): boolean {
    return radioState(this.getFacts(deviceId), Date.now()) === "silent";
  }

  /**
   * Keeps clients in step with the Radio responding check. The check can start
   * failing with no event at all, because time passing is what fails it, so a
   * timer stands in for that moment. This runs when a request opens the window,
   * when a frame closes it, and when the timer fires, never once per frame.
   */
  sync(deviceId: string): void {
    this.stop(deviceId);

    const facts = this.getFacts(deviceId);
    const state = radioState(facts, Date.now());
    if (state === "waiting" && facts.unansweredSinceAt !== null && !this.deps.isShuttingDown()) {
      const dueMs = Date.parse(facts.unansweredSinceAt) + RADIO_RESPONSE_WINDOW_MS;
      // A timer can fire a moment early. This then finds "waiting" and waits again.
      this.timers.set(
        deviceId,
        setTimeout(() => this.sync(deviceId), Math.max(dueMs - Date.now(), 1)),
      );
    }

    this.deps.onCheck(deviceId, state === "silent");
  }

  /** Cancels the device's response-window timer. */
  stop(deviceId: string): void {
    clearTimeout(this.timers.get(deviceId));
    this.timers.delete(deviceId);
  }

  /** Cancels every timer, for daemon shutdown. */
  stopAll(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
