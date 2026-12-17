import { describe, expect, it } from "vitest";
import { messagePushSupport, urlBase64ToUint8Array } from "../messagePush";

describe("messagePush", () => {
  it("wandelt URL-safe Base64 in Bytes um", () => {
    // "hello" in URL-safe Base64 ohne Padding
    expect(Array.from(urlBase64ToUint8Array("aGVsbG8"))).toEqual([104, 101, 108, 108, 111]);
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });

  it("meldet fehlende Browser-Unterstuetzung", () => {
    expect(messagePushSupport()).toBe("unsupported");
  });
});
