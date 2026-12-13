import { asWire, str } from "../wire";
import { sanitizeEfaHtml } from "../sanitize";
import type { Notice } from "@/domain/notice";

/**
 * Meldungen, die EFA an eine Fahrt oder Verbindung haengt ("infos").
 *
 * Aufbau je Eintrag (aus echten Antworten, 2026-10-24 und 2026-12-13):
 *   infoLinkText: Zeile mit den betroffenen Linien, oft leer
 *   infoLinkURL:  Adresse der vollen Information (nur ein Link, kein Bild)
 *   infoText:     { content: HTML, subject: Betreff/Titel, subtitle: Zeile darunter }
 *
 * Der Titel steht in `infoText.subject` (z. B. "Bozen: Strecken wegen
 * Fußballspiel geändert"). `infoLinkText` ist bei Fahrt-Meldungen meist leer —
 * wurde nur dieser gelesen, zeigte jede Meldung den Ersatztext "Hinweis".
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
        // Betreff zuerst: er ist der eigentliche Titel. `infoLinkText` (Linien)
        // und `subtitle` sind nur der Rückfall, wenn EFA keinen Betreff liefert.
        title: str(text.subject).trim() || str(eintrag.infoLinkText).trim() || str(text.subtitle).trim() || "Hinweis",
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
