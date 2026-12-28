import sanitizeHtml from "sanitize-html";
import type { SanitizedHtml } from "@/domain/sanitizedHtml";

/**
 * HTML aus EFA bereinigen — nur harmlose Tags durchlassen.
 * EFA liefert HTML in `infoText.content` und `infoLink.content`. Das wird
 * per `dangerouslySetInnerHTML` gerendert. Ohne Sanitization wäre das ein
 * Stored-XSS-Vektor, falls der EFA-Server kompromittiert oder manipuliert wird.
 * Erlaubt: Absätze, Listen, Links, Fett/Kursiv, Zeilenumbrüche.
 * Entfernt: Script, Style, iframe, Formulare, Event-Handler, etc.
 *
 * Der Rückgabetyp `SanitizedHtml` ist der Grund, warum die Anzeige nicht
 * versehentlich rohen Wire-Text rendert: es gibt keine andere Stelle, die
 * diesen Typ erzeugt.
 */
export function sanitizeEfaHtml(dirty: string): SanitizedHtml {
  return sanitizeHtml(dirty, {
    allowedTags: [
      "p", "br", "b", "i", "strong", "em", "u", "s",
      "ul", "ol", "li",
      "a", "span", "div",
      "h1", "h2", "h3", "h4", "h5", "h6",
      "blockquote", "pre", "code",
      "table", "thead", "tbody", "tr", "th", "td",
      "img",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      span: ["class"],
      div: ["class"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
    },
    allowedSchemes: ["https", "http", "mailto"],
    // Links in neuem Tab öffnen und gegen Reverse-Tabnabbing absichern.
    transformTags: {
      a: (_tagName, attribs) => ({
        tagName: "a",
        attribs: {
          ...attribs,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
    },
    // Die eine Stelle, an der `SanitizedHtml` entsteht.
  }) as SanitizedHtml;
}
