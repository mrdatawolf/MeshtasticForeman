import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ close: vi.fn(), transport: vi.fn(), fail: true }));
vi.mock("serialport", () => ({
  SerialPort: class {
    close = mocks.close.mockImplementation(() => {
      throw new Error("Port is not open");
    });
    open(callback: (error?: Error) => void) {
      queueMicrotask(() => callback(mocks.fail ? new Error("cannot open bad port") : undefined));
    }
  },
}));
vi.mock("@meshtastic/transport-node-serial", () => ({ TransportNodeSerial: mocks.transport }));

import { openSerialTransport } from "./open-serial-transport.js";

describe("openSerialTransport", () => {
  it("rejects a failed open without closing an unopened port or constructing a transport", async () => {
    await expect(openSerialTransport("bad", 115200)).rejects.toThrow("cannot open bad port");
    expect(mocks.close).not.toHaveBeenCalled();
    expect(mocks.transport).not.toHaveBeenCalled();
  });
  it("uses the unchanged upstream transport after a successful open", async () => {
    mocks.fail = false;
    await openSerialTransport("mock", 115200);
    expect(mocks.transport).toHaveBeenCalledOnce();
  });
});
