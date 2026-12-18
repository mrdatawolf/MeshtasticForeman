import { describe, expect, it } from "vitest";

import { hwModel } from "./hwModels.js";

describe("hwModel", () => {
  const protoMap = new Map([
    [10, "OTHER_NAME"],
    [500, "NEW_RADIO_V2"],
  ]);

  it("prefers the built-in name over the API", () => {
    expect(hwModel(10, protoMap)).toBe("Heltec V2 1");
  });

  it("formats names found only in the API map", () => {
    expect(hwModel(500, protoMap)).toBe("New Radio V2");
  });

  it("shows the ID for an unknown model", () => {
    expect(hwModel(501, protoMap)).toBe("#501");
  });

  it("shows a dash for null and UNSET", () => {
    expect(hwModel(null, protoMap)).toBe("—");
    expect(hwModel(0, protoMap)).toBe("—");
  });
});
