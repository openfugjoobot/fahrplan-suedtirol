import { timingSafeEqual } from "node:crypto";

/*
  Bearer-Token aus dem Authorization-Header — eine Stelle für alle Routen.

  Vorher stand dieselbe Funktion zweimal (Push- und Begleiter-Dispatch) und
  ein drittes Mal in eigener Form in der Geräte-Route. Die drei waren sich
  fast gleich: die Geräte-Route verglich das Schema ohne Rücksicht auf
  Gross-/Kleinschreibung, die Dispatch-Routen verlangten exakt `Bearer `.
  Ein Cron-Client mit `bearer` scheiterte damit an einer Route und nicht an
  der anderen.

  RFC 6750 sagt: das Schema ist ohne Rücksicht auf Gross-/Kleinschreibung zu
  lesen. Deshalb hier für alle gleich.
*/

/** Token hinter `Bearer`, oder `null` wenn der Header fehlt oder falsch ist. */
export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const treffer = /^\s*bearer\s+(.+)$/i.exec(header);
  const token = treffer?.[1]?.trim();
  return token ? token : null;
}

/**
 * Vergleicht ein Geheimnis aus dem Header in konstanter Zeit.
 *
 * Die Längenprüfung davor ist Absicht: `timingSafeEqual` wirft bei
 * unterschiedlicher Länge, und ein Wurf wäre selbst wieder ein Signal.
 * Dass die Länge des Geheimnisses durchsickert, ist hier unkritisch — sie
 * ist bei einem gesetzten Secret bekannt.
 */
export function secretMatches(header: string | null, secret: string): boolean {
  const token = bearerToken(header);
  if (!token) return false;
  const given = Buffer.from(token);
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
