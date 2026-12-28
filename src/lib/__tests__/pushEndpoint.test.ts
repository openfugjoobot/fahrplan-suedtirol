import { describe, expect, it } from "vitest";
import { isSafePushEndpoint } from "../pushEndpoint";

/*
  Der Endpunkt eines Push-Abos wird beim Cron-Lauf vom Server aufgerufen.
  Diese Pruefung ist die Grenze zwischen „irgendwo im Internet" und „in
  unserem Netz".
*/
describe("isSafePushEndpoint", () => {
  it("nimmt oeffentliche https-Adressen an", () => {
    for (const ok of [
      "https://fcm.googleapis.com/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/xyz",
      "https://push.example/a",
    ]) {
      expect(isSafePushEndpoint(ok), ok).toBe(true);
    }
  });

  it("verlangt https", () => {
    expect(isSafePushEndpoint("http://push.example/a")).toBe(false);
  });

  it("weist Loopback und linke Adressen ab", () => {
    for (const bad of [
      "https://127.0.0.1/push",
      "https://127.1.2.3/push",
      "https://localhost/push",
      "https://foo.localhost/push",
      "https://[::1]/push",
      "https://2130706433/push",
    ]) {
      expect(isSafePushEndpoint(bad), bad).toBe(false);
    }
  });

  it("weist private Netze und Cloud-Metadaten ab", () => {
    for (const bad of [
      "https://10.0.0.5/push",
      "https://172.16.0.1/push",
      "https://172.31.255.255/push",
      "https://192.168.1.1/push",
      "https://169.254.169.254/latest/meta-data/",
      "https://100.64.0.1/push",
      "https://0.0.0.0/push",
      "https://[fe80::1]/push",
      "https://[fd00::1]/push",
    ]) {
      expect(isSafePushEndpoint(bad), bad).toBe(false);
    }
  });

  it("laesst oeffentliche Adressen in privaten Bereichen in Ruhe", () => {
    // 172.15 und 172.32 sind NICHT privat — die Grenze ist 16..31.
    expect(isSafePushEndpoint("https://172.15.0.1/push")).toBe(true);
    expect(isSafePushEndpoint("https://172.32.0.1/push")).toBe(true);
  });

  it("weist Unsinn ab", () => {
    expect(isSafePushEndpoint("")).toBe(false);
    expect(isSafePushEndpoint("push.example")).toBe(false);
  });
});
