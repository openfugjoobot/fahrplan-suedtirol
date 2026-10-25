/**
 * Darstellungswahl der App. Hier, damit Layout und Kopfzeile dieselbe Quelle
 * benutzen: die Kopfzeile schaltet, das Layout setzt sie VOR dem Laden.
 */
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "fahrplan-theme";

/**
 * Gespeicherte Darstellung anwenden und die Farbe der Browser-Leiste setzen.
 *
 * Fuer Seiten, die NICHT das Inline-Skript im Kopf ausfuehren — die 404-Seite
 * wird erst im Browser gerendert, dort kommt das Skript als Teil von React und
 * laeuft deshalb nicht. Sie ruft diese Funktion selbst auf.
 */
export function applyStoredTheme(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  try {
    const wahl = window.localStorage.getItem(THEME_KEY) ?? "system";
    const dunkel =
      wahl === "dark" ||
      (wahl === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dunkel ? "dark" : "light";
    const farbe = getComputedStyle(document.documentElement).getPropertyValue("--chrome-color").trim();
    if (!farbe) return;
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
    for (const meta of metas) meta.removeAttribute("media");
    metas[0]?.setAttribute("content", farbe);
    for (const meta of metas.slice(1)) meta.remove();
  } catch {
    /* Ohne Speicher gilt die Systemeinstellung. */
  }
}

/**
 * Ganz früh im Dokument: gespeicherte Darstellung anwenden und die Farbe der
 * Browser-Leiste setzen.
 *
 * Ohne dieses Skript startet die App immer im hellen Zustand und schaltet erst
 * nach dem Laden auf dunkel: In der installierten App sieht man beim Start
 * einen hellen Blitz, und die Systemleiste bekommt kurz die falsche Farbe.
 * Deshalb inline und vor der App, nicht im React-Effekt.
 */
export const THEME_BOOT_SCRIPT = `
(function () {
  try {
    var key = "${THEME_KEY}";
    var wahl = window.localStorage.getItem(key) || "system";
    var dunkel =
      wahl === "dark" ||
      (wahl === "system" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dunkel ? "dark" : "light";
    /*
      Farbe der Browser-Leiste nachziehen, sobald das CSS steht: sie kommt aus
      dem Token --chrome-color, damit es nur EINE Quelle gibt (der
      Design-Waechter verbietet Rohfarben in Komponenten). Das Stylesheet ist
      render-blockierend, zur DOMContentLoaded also bereits angewendet.
    */
    var setzen = function () {
      var farbe = getComputedStyle(document.documentElement).getPropertyValue("--chrome-color").trim();
      if (!farbe) return;
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i += 1) metas[i].removeAttribute("media");
      if (metas[0]) metas[0].setAttribute("content", farbe);
      for (var j = metas.length - 1; j >= 1; j -= 1) metas[j].remove();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", setzen);
    } else {
      setzen();
    }
  } catch (fehler) {
    /* Ohne Speicher (privater Modus): Systemeinstellung gilt, nichts zu tun. */
  }
})();
`;
