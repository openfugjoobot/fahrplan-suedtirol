import type { SanitizedHtml } from "@/domain/sanitizedHtml";

/**
 * Test-Fixture fuer bereinigtes HTML.
 *
 * In der Anwendung entsteht `SanitizedHtml` nur in `sanitizeEfaHtml`. Fixtures
 * brauchen keinen echten Sanitizer-Lauf — sie stellen den Typ her, damit der
 * Test denselben Vertrag erfuellt wie der Produktivcode. Der Cast steht
 * deshalb genau hier und nicht an jeder Fundstelle.
 */
export function testHtml(html: string): SanitizedHtml {
  return html as SanitizedHtml;
}
