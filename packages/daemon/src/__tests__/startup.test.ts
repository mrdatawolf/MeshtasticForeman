import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const steps: string[] = [];
  const stage = (name: string) =>
    vi.fn(async () => {
      steps.push(name);
    });
  return { steps, stage, connect: vi.fn() };
});
vi.mock("../db/client.js", () => ({ db: {} }));
vi.mock("../db/open.js", () => ({ clearDbLock: vi.fn() }));
vi.mock("../config.js", () => ({
  loadConfig: () => ({
    api: {},
    bot: {},
    mqtt: {},
    meshtastic: { port: "fake" },
    retention: {},
    coverage: {},
  }),
}));
vi.mock("../activity/console-log.js", () => ({ consoleLog: { install: vi.fn() } }));
vi.mock("../db/migrations.js", () => ({ runMigrations: h.stage("migrate") }));
vi.mock("fastify", () => ({
  default: () => ({
    register: h.stage("plugin"),
    listen: h.stage("listen"),
    setNotFoundHandler: vi.fn(),
  }),
}));
vi.mock("../device/device-manager.js", () => ({
  DeviceManager: class {
    on() {}
    connect = h.connect;
  },
}));
vi.mock("../db/repositories/retention.js", () => ({ startRetentionSweep: vi.fn() }));
vi.mock("../hw-models.js", () => ({ syncHwModels: h.stage("sync") }));
vi.mock("../routes/devices.js", () => ({ registerDeviceRoutes: h.stage("devices") }));
vi.mock("../routes/debug.js", () => ({ registerDebugRoutes: h.stage("debug") }));
vi.mock("../routes/analytics.js", () => ({ registerAnalyticsRoutes: h.stage("analytics") }));
vi.mock("../routes/coverage.js", () => ({ registerCoverageRoutes: h.stage("coverage") }));
vi.mock("../routes/proposals.js", () => ({ registerProposalRoutes: h.stage("proposals") }));
vi.mock("../routes/health.js", () => ({ registerHealthRoutes: h.stage("health") }));
vi.mock("../routes/terrain-cache.js", () => ({
  registerTerrainCacheRoutes: h.stage("terrain-cache"),
}));
vi.mock("../routes/websocket.js", () => ({ registerWsRoute: h.stage("websocket") }));
import { main } from "../index.js";
const stages = [
  "migrate",
  "plugin",
  "plugin",
  "plugin",
  "devices",
  "debug",
  "analytics",
  "coverage",
  "proposals",
  "health",
  "terrain-cache",
  "websocket",
  "listen",
];
describe("startup", () => {
  beforeEach(() => {
    h.steps.length = 0;
    h.connect.mockReset();
  });
  it.each(stages.map((_, i) => i + 1))("stops after boundary %i", async (boundary) => {
    await main(() => h.steps.length >= boundary);
    expect(h.steps).toEqual(stages.slice(0, boundary));
    expect(h.connect).not.toHaveBeenCalled();
  });
  it("listens before connecting and finishes while connection is pending", async () => {
    h.connect.mockImplementation(() => {
      expect(h.steps).toContain("listen");
      return new Promise(() => {});
    });
    await main(() => false);
    expect(h.connect).toHaveBeenCalledOnce();
    expect(h.steps).toContain("sync");
  });
  it("handles radio failure", async () => {
    h.connect.mockRejectedValue(new Error("cannot open"));
    await expect(main(() => false)).resolves.toBeUndefined();
    expect(h.steps).toContain("sync");
  });
});
