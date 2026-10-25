import { VISIBLE_PRIORITIES, type Priority, type TrafficMessage } from "@/domain/message";
import { arr, asWire, str } from "../wire";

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
export function mapMessages(payload: unknown): TrafficMessage[] {
  const body = asWire(payload);
  const additional = asWire(body.additionalInformation);
  const travel = asWire(additional.travelInformations);

  return arr(travel.travelInformation)
    .map(asWire)
    .filter((message) => message.valid !== "false" && message.publish !== "0")
    .map((message) => {
      const links = arr(message.infoLink).map(asWire);
      const german = links.find((link) => link.language === "de") ?? links[0] ?? {};
      const concern = arr(message.concernedLines).map(asWire);
      const lines = [
        ...new Set(concern.map((entry) => str(entry.lineName || entry.number).trim()).filter(Boolean)),
      ];
      const germanWire = asWire(german);
      // Erste Gueltigkeitsperiode ist die Anzeige-Periode der Meldung.
      const period = asWire(arr(message.validityPeriod)[0]);
      return {
        id: str(message.infoID),
        // Steuert das Icon — nicht aus dem Text raten.
        type: str(message.type).trim(),
        subject: str(germanWire.subject || germanWire.infoLinkText || "Meldung").trim(),
        title: str(germanWire.infoLinkText).trim(),
        html: str(germanWire.content),
        priority: (str(message.priority) || "normal") as Priority,
        provider: str(message.providerCode),
        lines,
        validFrom: isoDate(period.itdDateTime_From),
        validTo: isoDate(period.itdDateTime_To),
      };
    })
    .filter((message) => VISIBLE_PRIORITIES.includes(message.priority));
}
