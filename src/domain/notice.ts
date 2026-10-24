/**
 * Eine Meldung, die EFA an eine Fahrt oder Verbindung haengt.
 * `html` ist Fremdinhalt (EFA); die Anzeige entschaerft ihn wie bei den Meldungen.
 */
export interface Notice {
  title: string;
  subtitle?: string;
  html: string;
  url?: string;
}
