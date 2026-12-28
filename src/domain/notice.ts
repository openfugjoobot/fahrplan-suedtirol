import type { SanitizedHtml } from "./sanitizedHtml";

/**
 * Eine Meldung, die EFA an eine Fahrt oder Verbindung haengt.
 * `html` ist Fremdinhalt (EFA) und deshalb typisiert: nur bereinigt.
 */
export interface Notice {
  /** EFA-Einordnung (stopInfo | lineInfo | tripInfo) — steuert das Icon. */
  type?: string;
  title: string;
  subtitle?: string;
  html: SanitizedHtml;
  url?: string;
}
