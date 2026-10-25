import { fetchMessages } from "@/efa/endpoints/addInfo";
import { efaLanguage, type Locale } from "@/i18n/config";
import type { TrafficMessage } from "@/domain/message";
import { cache, TTL } from "../cache";

export async function getMessages(locale: Locale = "en"): Promise<TrafficMessage[]> {
  /*
    Sprache im Schluessel: EFA liefert die Meldungstexte in der Sprache des
    Aufrufers. Ohne sie im Schluessel bekaeme der zweite Nutzer die Texte des
    ersten.
  */
  return cache.wrap(`messages:${locale}`, TTL.messages, () => fetchMessages(efaLanguage(locale)));
}
