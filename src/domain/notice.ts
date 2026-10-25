/**
 * Eine Meldung, die EFA an eine Fahrt oder Verbindung haengt.
 * `html` ist Fremdinhalt (EFA); die Anzeige entschaerft ihn wie bei den Meldungen.
 */
export interface Notice {
  /** EFA-Einordnung (stopInfo | lineInfo | tripInfo) — steuert das Icon. */
  type?: string;
  title: string;
  subtitle?: string;
  html: string;
  url?: string;
}
