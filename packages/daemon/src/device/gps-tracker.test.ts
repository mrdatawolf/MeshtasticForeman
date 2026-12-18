import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GpsTracker, gpsStoppedArrivingLimitMs } from "./gps-tracker.js";

import type { GpsDetail } from "@foreman/shared";

const ID = "dev-1";
const GPS_ON = { gpsMode: 1, positionBroadcastSecs: 60 };

const detail: GpsDetail = {
  latitude: 1,
  longitude: 2,
  altitude: null,
  satsInView: null,
  fixType: null,
  fixQuality: null,
  pdop: null,
  hdop: null,
  locationSource: 2,
  gpsTimestamp: "2026-12-17T00:00:00.000Z",
};

describe("GpsTracker", () => {
  let connectedAt: string | undefined;
  let shuttingDown: boolean;
  let changes: string[];
  let gps: GpsTracker;

  beforeEach(() => {
    vi.useFakeTimers();
    connectedAt = new Date().toISOString();
    shuttingDown = false;
    changes = [];
    gps = new GpsTracker({
      fixTimeoutMinutes: 10,
      getConnectedAt: () => connectedAt,
      isShuttingDown: () => shuttingDown,
      onFailedChange: (id) => changes.push(id),
    });
  });

  afterEach(() => vi.useRealTimers());

  it("fails once the first-fix timeout passes with GPS enabled, and reports the change once", () => {
    gps.setSettings(ID, GPS_ON);
    vi.advanceTimersByTime(10 * 60_000 - 1);
    expect(gps.hasFailed(ID)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(gps.hasFailed(ID)).toBe(true);
    expect(changes).toEqual([ID]);
  });

  it("never fails when GPS is not enabled", () => {
    gps.setSettings(ID, { gpsMode: 0, positionBroadcastSecs: 60 });
    vi.advanceTimersByTime(60 * 60_000);
    expect(gps.hasFailed(ID)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("recovers on a fix, says it had failed, and keeps the fix", () => {
    gps.setSettings(ID, GPS_ON);
    vi.advanceTimersByTime(10 * 60_000);
    expect(gps.recordFix(ID, detail)).toBe(true);
    expect(gps.hasFailed(ID)).toBe(false);
    expect(gps.hasPosition(ID)).toBe(true);
    expect(gps.getDetail(ID)).toEqual(detail);
    expect(changes).toEqual([ID, ID]);
  });

  it("fails again when fixes stop arriving for three broadcast intervals", () => {
    gps.setSettings(ID, GPS_ON);
    expect(gps.recordFix(ID, detail)).toBe(false);
    vi.advanceTimersByTime(gpsStoppedArrivingLimitMs(60) - 1);
    expect(gps.hasFailed(ID)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(gps.hasFailed(ID)).toBe(true);
  });

  it("does nothing for a device that is not connected or while shutting down", () => {
    connectedAt = undefined;
    gps.setSettings(ID, GPS_ON);
    expect(vi.getTimerCount()).toBe(0);
    connectedAt = new Date().toISOString();
    shuttingDown = true;
    gps.sync(ID);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clear keeps the last fix shown; forget drops it", () => {
    gps.setSettings(ID, GPS_ON);
    gps.recordFix(ID, detail);
    gps.clear(ID);
    expect(vi.getTimerCount()).toBe(0);
    expect(gps.hasPosition(ID)).toBe(true);
    gps.forget(ID);
    expect(gps.hasPosition(ID)).toBe(false);
    expect(gps.getDetail(ID)).toBeUndefined();
  });

  it("stopAll cancels every timer", () => {
    gps.setSettings("a", GPS_ON);
    gps.setSettings("b", GPS_ON);
    expect(vi.getTimerCount()).toBe(2);
    gps.stopAll();
    expect(vi.getTimerCount()).toBe(0);
  });
});
