import { asWire, str } from "../wire";
import { sanitizeEfaHtml } from "../sanitize";
import type { Notice } from "@/domain/notice";

/**
 * Meldungen, die EFA an eine Fahrt oder Verbindung haengt ("infos").
 *
 * Aufbau je Eintrag (aus einer echten Antwort, 2026-10-24):
 *   infoLinkText: Titelzeile, z. B. "Linee 442 e 443"
 *   infoLinkURL:  Adresse der vollen Information (nur ein Link, kein Bild)
 *   infoText:     { content: HTML, subtitle: Zeile darunter }
 *
 * Der Text kommt als HTML aus EFA — er wird angezeigt wie die Meldungen aus der
 * Meldungsliste (gleiche Behandlung, nichts wird selbst gebaut).
 */
export function mapNotices(raw: unknown, type?: string): Notice[] | undefined {
  // EFA liefert entweder null oder eine Liste (bei genau einem Eintrag auch ein Objekt).
  if (raw === null || raw === undefined) return undefined;
  /*
    EFA liefert die Liste je nach Ausgabeform unterschiedlich: als Array (JSON)
    oder geschachtelt unter `info` (aus der XML-Umwandlung, so fragt die App ab).
    Beides muss hier ankommen — sonst bleibt die Anzeige leer, obwohl die
    Meldung in der Antwort steht.
  */
  const entpackt = Array.isArray(raw) ? raw : (asWire(raw).info ?? raw);
  const eintraege = Array.isArray(entpackt) ? entpackt : [entpackt];
  const notices = eintraege
    .map(asWire)
    .map((eintrag) => {
      const text = asWire(eintrag.infoText);
      return {
        // Einordnung kommt aus dem EFA-Block (stopInfos/lineInfos/tripInfos).
        type: type?.trim() || undefined,
        title: str(eintrag.infoLinkText).trim() || str(text.subtitle).trim() || "Hinweis",
        subtitle: str(text.subtitle).trim() || undefined,
        html: sanitizeEfaHtml(str(text.content).trim()),
        url: str(eintrag.infoLinkURL).trim() || undefined,
      };
    })
    .filter((notice) => Boolean(notice.html));
  return notices.length ? notices : undefined;
}

/** Nur die Anzahl — die Anzeige braucht oft nur sie. */
export function countNotices(notices: Notice[] | undefined): number {
  return notices?.length ?? 0;
}
