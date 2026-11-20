import type { EfaLanguage } from "@/i18n/config";
import { VISIBLE_PRIORITIES, type Priority, type TrafficMessage } from "@/domain/message";
import { arr, asWire, str } from "../wire";
import { sanitizeEfaHtml } from "../sanitize";

/** EFA-Datum "itdDate{year,month,day}" -> "YYYY-MM-DD". */
function isoDate(wire: unknown): string | undefined {
  const d = asWire(asWire(wire).itdDate);
  const year = str(d.year).trim();
  const month = str(d.month).trim().padStart(2, "0");
  const day = str(d.day).trim().padStart(2, "0");
  return year && month !== "00" && day !== "00" ? `${year}-${month}-${day}` : undefined;
}

/**
 * Traffic messages require the AIXMLReduction set used by the separate
 * trafficMessages bundle — without it EFA returns an unfiltered body.
 */
/**
 * Meldungen aus der EFA-Antwort.
 *
 * Jede Meldung traegt ALLE Sprachfassungen in `infoLink[]` — je Sprache ein
 * Eintrag mit `infoLinkText` (Betreff) und `content` (HTML). Vorher wurde fest
 * die deutsche Fassung genommen, deshalb blieben die Meldungen auch auf
 * Italienisch deutsch.
 */
export function mapMessages(payload: unknown, language: EfaLanguage = "de"): TrafficMessage[] {
  const body = asWire(payload);
  const additional = asWire(body.additionalInformation);
  const travel = asWire(additional.travelInformations);

  return arr(travel.travelInformation)
    .map(asWire)
    .filter((message) => message.valid !== "false" && message.publish !== "0")
    .map((message) => {
      const links = arr(message.infoLink).map(asWire);
      /*
        Gewuenschte Sprache, sonst Deutsch, sonst die erste Fassung — eine
        Meldung ohne Uebersetzung soll nicht verschwinden.
      */
      const passend =
        links.find((link) => link.language === language) ??
        links.find((link) => link.language === "de") ??
        links[0] ??
        {};
      const concern = arr(message.concernedLines).map(asWire);
      const lines = [
        ...new Set(concern.map((entry) => str(entry.lineName || entry.number).trim()).filter(Boolean)),
      ];
      const wire = asWire(passend);
      // Erste Gueltigkeitsperiode ist die Anzeige-Periode der Meldung.
      const period = asWire(arr(message.validityPeriod)[0]);
      return {
        id: str(message.infoID),
        // Steuert das Icon — nicht aus dem Text raten.
        type: str(message.type).trim(),
        subject: str(wire.subject || wire.infoLinkText || "Meldung").trim(),
        title: str(wire.infoLinkText).trim(),
        html: sanitizeEfaHtml(str(wire.content)),
        priority: (str(message.priority) || "normal") as Priority,
        provider: str(message.providerCode),
        lines,
        validFrom: isoDate(period.itdDateTime_From),
        validTo: isoDate(period.itdDateTime_To),
      };
    })
    .filter((message) => VISIBLE_PRIORITIES.includes(message.priority));
}
