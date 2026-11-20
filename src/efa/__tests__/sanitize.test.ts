import { describe, expect, it } from "vitest";
import { sanitizeEfaHtml } from "../sanitize";

describe("sanitizeEfaHtml", () => {
  it("entfernt Script-Tags", () => {
    expect(sanitizeEfaHtml('<p>Hallo</p><script>alert("xss")</script>')).toBe("<p>Hallo</p>");
  });

  it("entfernt Event-Handler", () => {
    const result = sanitizeEfaHtml('<p onmouseover="alert(1)">Text</p>');
    expect(result).not.toContain("onmouseover");
    expect(result).toContain("Text");
  });

  it("entfernt iframe", () => {
    expect(sanitizeEfaHtml('<iframe src="https://evil.com"></iframe><p>OK</p>')).toBe("<p>OK</p>");
  });

  it("behält harmlose Formatierung", () => {
    const input = "<p><strong>Fett</strong> und <em>kursiv</em></p><ul><li>Punkt</li></ul>";
    expect(sanitizeEfaHtml(input)).toBe(input);
  });

  it("öffnet Links in neuem Tab mit noopener", () => {
    const result = sanitizeEfaHtml('<a href="https://example.com">Link</a>');
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
    expect(result).toContain('href="https://example.com"');
  });

  it("entfernt javascript:-URLs", () => {
    const result = sanitizeEfaHtml('<a href="javascript:alert(1)">Klick</a>');
    expect(result).not.toContain("javascript:");
  });

  it("behält Bilder mit sicheren Attributen", () => {
    const result = sanitizeEfaHtml('<img src="https://example.com/img.png" alt="Bild" width="100">');
    expect(result).toContain('src="https://example.com/img.png"');
    expect(result).toContain('alt="Bild"');
  });

  it("leerer String bleibt leer", () => {
    expect(sanitizeEfaHtml("")).toBe("");
  });

  it("entfernt Style-Tags", () => {
    expect(sanitizeEfaHtml("<style>body{display:none}</style><p>Sichtbar</p>")).toBe("<p>Sichtbar</p>");
  });

  it("entfernt Formulare", () => {
    expect(sanitizeEfaHtml('<form action="https://evil.com"><input type="text"></form><p>OK</p>')).toBe("<p>OK</p>");
  });
});
