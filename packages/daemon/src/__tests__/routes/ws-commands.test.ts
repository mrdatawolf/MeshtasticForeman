import { describe, expect, it, vi } from "vitest";

import { handleClientCommand, type WsCommandContext } from "../../routes/ws-commands.js";

import type { DeviceManager } from "../../device/device-manager.js";
import type { PGlite } from "@electric-sql/pglite";
import type { ClientCommand, ServerEvent } from "@foreman/shared";
import type { WebSocket } from "ws";

const DEVICE_ID = "123e4567-e89b-12d3-a456-426614174000";
const NODE_ID = 0x1234abcd;

function setup(meshDevice: Record<string, unknown> | null, manager: Record<string, unknown> = {}) {
  const sent: unknown[] = [];
  const broadcasts: ServerEvent[] = [];
  const db = { query: vi.fn().mockResolvedValue({ rows: [] }) };
  const ctx: WsCommandContext = {
    socket: { send: (json: string) => sent.push(JSON.parse(json)) } as unknown as WebSocket,
    deviceManager: {
      getDevice: vi.fn().mockReturnValue(meshDevice ? { meshDevice } : undefined),
      getMyNodeId: vi.fn().mockReturnValue(42),
      ...manager,
    } as unknown as DeviceManager,
    packetSubscriptions: new Set(),
    db: db as unknown as PGlite,
    broadcast: (event) => broadcasts.push(event),
  };
  return { ctx, sent, broadcasts, db };
}

const run = (command: ClientCommand, ctx: WsCommandContext) => handleClientCommand(command, ctx);

describe("message:send", () => {
  const command: ClientCommand = {
    type: "message:send",
    payload: { deviceId: DEVICE_ID, text: "hi", toNodeId: NODE_ID, channelIndex: 0, wantAck: true },
  };

  it("sends, saves the message and broadcasts it as sent", async () => {
    const sendText = vi.fn().mockResolvedValue(777);
    const { ctx, sent, broadcasts, db } = setup({ sendText });
    await run(command, ctx);
    expect(sendText).toHaveBeenCalledWith("hi", NODE_ID, true, 0);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query.mock.calls[0][1]).toEqual(
      expect.arrayContaining([777, DEVICE_ID, 42, NODE_ID, "hi", true, "pending"]),
    );
    expect(sent).toEqual([]);
    expect(broadcasts).toEqual([
      {
        type: "message:sent",
        payload: expect.objectContaining({
          packetId: 777,
          fromNodeId: 42,
          toNodeId: NODE_ID,
          role: "sent",
          ackStatus: "pending",
        }),
      },
    ]);
  });

  it("reports an unknown device and sends nothing", async () => {
    const { ctx, sent, broadcasts, db } = setup(null);
    await run(command, ctx);
    expect(sent).toEqual([
      {
        type: "error",
        payload: { code: "DEVICE_NOT_FOUND", message: `No device with id ${DEVICE_ID}` },
      },
    ]);
    expect(broadcasts).toEqual([]);
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe("node:remove", () => {
  const command: ClientCommand = {
    type: "node:remove",
    payload: { deviceId: DEVICE_ID, nodeId: NODE_ID },
  };

  it("removes the node from the radio and the local database", async () => {
    const removeNodeByNum = vi.fn().mockResolvedValue(undefined);
    const { ctx, sent, db } = setup({ removeNodeByNum });
    await run(command, ctx);
    expect(removeNodeByNum).toHaveBeenCalledWith(NODE_ID);
    expect(db.query).toHaveBeenCalledWith(
      "DELETE FROM nodes WHERE device_id = $1 AND node_id = $2",
      [DEVICE_ID, NODE_ID],
    );
    expect(sent).toEqual([{ type: "node:removed", payload: { nodeId: NODE_ID } }]);
  });

  it("still clears the local copy when the radio refuses", async () => {
    const removeNodeByNum = vi.fn().mockRejectedValue(new Error("serial closed"));
    const { ctx, sent, db } = setup({ removeNodeByNum });
    await run(command, ctx);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([{ type: "node:removed", payload: { nodeId: NODE_ID } }]);
  });
});

describe("device:set-config", () => {
  const command: ClientCommand = {
    type: "device:set-config",
    payload: { deviceId: DEVICE_ID, namespace: "radio", section: "lora", value: { region: 1 } },
  };

  it("applies the section and replies with nothing on success", async () => {
    const applyConfigSection = vi.fn().mockResolvedValue(undefined);
    const { ctx, sent } = setup(null, { applyConfigSection });
    await run(command, ctx);
    expect(applyConfigSection).toHaveBeenCalledWith(DEVICE_ID, "radio", "lora", { region: 1 });
    expect(sent).toEqual([]);
  });

  it("reports SET_CONFIG_FAILED with the reason", async () => {
    const applyConfigSection = vi.fn().mockRejectedValue(new Error("not connected"));
    const { ctx, sent } = setup(null, { applyConfigSection });
    await run(command, ctx);
    expect(sent).toEqual([
      { type: "error", payload: { code: "SET_CONFIG_FAILED", message: "not connected" } },
    ]);
  });
});

describe("mqtt:toggle", () => {
  it("reports NO_MQTT when no gateway is configured", async () => {
    const { ctx, sent, broadcasts } = setup(null);
    await run({ type: "mqtt:toggle", payload: { enabled: true } }, ctx);
    expect(sent).toEqual([
      { type: "error", payload: { code: "NO_MQTT", message: "MQTT gateway not configured" } },
    ]);
    expect(broadcasts).toEqual([]);
  });
});

describe("packets:subscribe", () => {
  it("adds and removes the socket from the raw packet subscribers", async () => {
    const { ctx } = setup({});
    await run({ type: "packets:subscribe", payload: { deviceId: DEVICE_ID, enabled: true } }, ctx);
    expect(ctx.packetSubscriptions.has(ctx.socket)).toBe(true);
    await run({ type: "packets:subscribe", payload: { deviceId: DEVICE_ID, enabled: false } }, ctx);
    expect(ctx.packetSubscriptions.has(ctx.socket)).toBe(false);
  });
});
