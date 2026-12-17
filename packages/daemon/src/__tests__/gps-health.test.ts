import { afterEach, expect, it, vi } from "vitest";

import { loadConfig } from "../config.js";
import { DeviceManager, gpsStoppedArrivingLimitMs } from "../device/device-manager.js";

import type { PGlite } from "@electric-sql/pglite";

afterEach(() => vi.useRealTimers());

it("validates the first-fix setting", () => {
  expect(loadConfig({}).gpsFixTimeoutMinutes).toBe(30);
  expect(loadConfig({ GPS_FIX_TIMEOUT_MINUTES: "12" }).gpsFixTimeoutMinutes).toBe(12);
  for (const value of ["0", "-1", "1.5", "bad", ""]) {
    expect(() => loadConfig({ GPS_FIX_TIMEOUT_MINUTES: value })).toThrow("GPS_FIX_TIMEOUT_MINUTES");
  }
});

it("uses three effective broadcast intervals", () => {
  expect(gpsStoppedArrivingLimitMs(0)).toBe(2_700_000);
  expect(gpsStoppedArrivingLimitMs(60)).toBe(180_000);
});

it("times out, recovers, expires again, excludes disabled modes and clears timers", () => {
  vi.useFakeTimers();
  const manager = new DeviceManager({} as PGlite, { bot: { enabled: false } });
  // Exercise the timer boundary without opening any transport.
  const internal = manager as unknown as {
    devices: Map<string, unknown>;
    gps: {
      settings: Map<string, { gpsMode: number; positionBroadcastSecs: number }>;
      lastFix: Map<string, number>;
      sync(id: string): void;
      clear(id: string): void;
    };
  };
  const state = {
    devices: internal.devices,
    gpsSettings: internal.gps.settings,
    gpsLastFix: internal.gps.lastFix,
    _syncGps: (id: string) => internal.gps.sync(id),
    _clearGps: (id: string) => internal.gps.clear(id),
  };
  state.devices.set("a", { name: "A", port: "mock", connectedAt: new Date().toISOString() });
  state.gpsSettings.set("a", { gpsMode: 1, positionBroadcastSecs: 60 });
  const events = vi.fn();
  manager.on("event", events);
  state._syncGps("a");
  vi.advanceTimersByTime(1_799_999);
  expect(manager.isGpsFailed("a")).toBe(false);
  vi.advanceTimersByTime(1);
  expect(manager.isGpsFailed("a")).toBe(true);
  expect(events).toHaveBeenCalledTimes(1);
  state.gpsLastFix.set("a", Date.now());
  state._syncGps("a");
  expect(manager.isGpsFailed("a")).toBe(false);
  vi.advanceTimersByTime(179_999);
  expect(manager.isGpsFailed("a")).toBe(false);
  vi.advanceTimersByTime(1);
  expect(manager.isGpsFailed("a")).toBe(true);
  for (const gpsMode of [0, 2]) {
    state.gpsSettings.set("a", { gpsMode, positionBroadcastSecs: 60 });
    state._syncGps("a");
    vi.advanceTimersByTime(4_000_000);
    expect(manager.isGpsFailed("a")).toBe(false);
  }
  state._clearGps("a");
  expect(vi.getTimerCount()).toBe(0);
});
