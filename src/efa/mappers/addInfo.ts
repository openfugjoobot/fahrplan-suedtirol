import { VISIBLE_PRIORITIES, type Priority, type TrafficMessage } from "@/domain/message";
import { arr, asWire, str } from "../wire";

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
      return {
        id: str(message.infoID),
        subject: str(germanWire.subject || germanWire.infoLinkText || "Meldung").trim(),
        title: str(germanWire.infoLinkText).trim(),
        html: str(germanWire.content),
        priority: (str(message.priority) || "normal") as Priority,
        provider: str(message.providerCode),
        lines,
      };
    })
    .filter((message) => VISIBLE_PRIORITIES.includes(message.priority));
}
