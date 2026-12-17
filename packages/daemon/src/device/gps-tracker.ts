// Tracks each connected radio's own GPS: its latest fix, its GPS settings, and
// whether it has failed to get a fix in time (CONTRACT-013 GPS check). A failure
// needs time to pass with no event, so a timer stands in for that moment.
// DeviceManager owns one instance and re-emits device status when told to.
import type { GpsDetail } from "@foreman/shared";

/** The radio's position config as decoded from its config packet. */
export interface GpsSettings {
  /** 1 = GPS enabled; anything else means the radio is not expected to get fixes. */
  gpsMode: number;
  positionBroadcastSecs: number;
}

interface GpsTrackerDeps {
  /** Minutes a freshly connected radio may take to get its first fix (default 30). */
  fixTimeoutMinutes: number | undefined;
  /** When the device's current connection started, or undefined if it is not connected. */
  getConnectedAt(deviceId: string): string | undefined;
  isShuttingDown(): boolean;
  /** Called when a device's failed state flips, so its status can be re-sent. */
  onFailedChange(deviceId: string): void;
}

/** Provisional default awaiting Patrick’s hardware confirmation. */
export function gpsStoppedArrivingLimitMs(seconds: number): number {
  return 3 * (seconds > 0 ? seconds : 900) * 1000;
}

export class GpsTracker {
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private failed = new Set<string>();
  private lastFix = new Map<string, number>();
  private settings = new Map<string, GpsSettings>();
  /** Devices that have sent a valid GPS fix this session */
  private acquired = new Set<string>();
  /** Latest GPS detail per device */
  private details = new Map<string, GpsDetail>();

  constructor(private readonly deps: GpsTrackerDeps) {}

  /**
   * Records a fix from the radio's own GPS and re-checks the failed state.
   * Returns whether the device was in the failed state beforehand.
   */
  recordFix(deviceId: string, detail: GpsDetail): boolean {
    this.acquired.add(deviceId);
    this.lastFix.set(deviceId, Date.now());
    this.details.set(deviceId, detail);
    const wasFailed = this.failed.has(deviceId);
    this.sync(deviceId);
    return wasFailed;
  }

  setSettings(deviceId: string, settings: GpsSettings): void {
    this.settings.set(deviceId, settings);
    this.sync(deviceId);
  }

  /** Failed by timing alone; DeviceManager.isGpsFailed also excludes silent radios. */
  hasFailed(deviceId: string): boolean {
    return this.failed.has(deviceId);
  }

  hasPosition(deviceId: string): boolean {
    return this.acquired.has(deviceId);
  }

  getDetail(deviceId: string): GpsDetail | undefined {
    return this.details.get(deviceId);
  }

  /**
   * Recomputes whether the device's GPS has failed, and sets a timer for the
   * moment it would fail if no fix arrives. Only radios with GPS enabled can fail.
   */
  sync(deviceId: string): void {
    clearTimeout(this.timers.get(deviceId));
    this.timers.delete(deviceId);
    const connectedAt = this.deps.getConnectedAt(deviceId);
    if (connectedAt === undefined || this.deps.isShuttingDown()) return;
    const settings = this.settings.get(deviceId);
    const last = this.lastFix.get(deviceId);
    const due =
      last == null
        ? Date.parse(connectedAt) + (this.deps.fixTimeoutMinutes ?? 30) * 60_000
        : last + gpsStoppedArrivingLimitMs(settings?.positionBroadcastSecs ?? 0);
    const failed = settings?.gpsMode === 1 && Date.now() >= due;
    const changed = failed !== this.failed.has(deviceId);
    if (failed) this.failed.add(deviceId);
    else this.failed.delete(deviceId);
    if (settings?.gpsMode === 1 && !failed) {
      this.timers.set(
        deviceId,
        setTimeout(() => this.sync(deviceId), Math.max(1, due - Date.now())),
      );
    }
    if (changed) this.deps.onFailedChange(deviceId);
  }

  /** Stops timing and drops the failure state and settings, but keeps the last fix shown. */
  clear(deviceId: string): void {
    clearTimeout(this.timers.get(deviceId));
    this.timers.delete(deviceId);
    this.failed.delete(deviceId);
    this.lastFix.delete(deviceId);
    this.settings.delete(deviceId);
  }

  /** Drops everything about a device whose connection has ended. */
  forget(deviceId: string): void {
    this.clear(deviceId);
    this.acquired.delete(deviceId);
    this.details.delete(deviceId);
  }

  /** Cancels every timer, for daemon shutdown. */
  stopAll(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
