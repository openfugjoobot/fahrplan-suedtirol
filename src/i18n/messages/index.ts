import type { Locale } from "../config";
import { de } from "./de";
import { en } from "./en";
import { it } from "./it";

/**
 * Die Schlüssel des deutschen Katalogs sind die Wahrheit. `Messages` verlangt
 * sie in jeder Sprache — ein fehlender oder überzähliger Schlüssel fällt
 * dadurch schon beim Typecheck auf, nicht erst im Betrieb.
 */
export type MessageKey = keyof typeof de;
export type Messages = Record<MessageKey, string>;

export const MESSAGES: Record<Locale, Messages> = { de, it, en };

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? MESSAGES.en;
}
