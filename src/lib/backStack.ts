/**
 * Zurück-Taste für Ebenen innerhalb der Auskunft.
 * Jede offene Ebene bekommt einen History-Eintrag auf derselben URL
 * (`pushState({ __fpBack: key })`); `popstate` schließt die oberste Ebene,
 * und Schließen per UI baut den Eintrag mit `history.go(-n)` ab. Kein Reload,
 * kein Query-Parameter — die Auskunftsseiten müssen statisch bleiben.
 * Details: ADR 0010.
 */

/** Schluessel im History-Eintrag — klein und namespaced. */
export const BACK_STATE_KEY = "__fpBack";

/** Offene Ebenen mit ihrem Schliessen (Map haelt die Oeffnungsreihenfolge). */
const offen = new Map<string, () => void>();

/** History-Eintraege, die uns gehoeren (unten → oben). */
let eintraege: string[] = [];

/** Selbst ausgeloeste Verlaufs-Spruenge. Deren `popstate` darf nichts
 * schliessen — sonst schloesse der Abbau einer Ebene die naechste mit.
 */
let erwartetePops = 0;

/**
 * Ebenen, die waehrend eines laufenden Rücksprungs aufgegangen sind. Ihr
 * Eintrag wird erst NACH dem Sprung geschoben: sonst landet der Sprung auf dem
 * frisch geschobenen Eintrag, und Verlauf und Ebenen laufen auseinander
 *.
 */
let ausstehendePushes: string[] = [];

/** Ein Abgleich ist bereits eingeplant. */
let abgleichGeplant = false;

let popstateRegistriert = false;

function geschichte(): History | null {
  return typeof window === "undefined" ? null : window.history;
}

function aktuellerSchluessel(): unknown {
  const state = geschichte()?.state as Record<string, unknown> | null | undefined;
  return state?.[BACK_STATE_KEY];
}

/** Oberste offene Ebene — die zuletzt geoeffnete. */
function obersteEbene(): string | null {
  let letzte: string | null = null;
  for (const key of offen.keys()) letzte = key;
  return letzte;
}

function registrierePopstate(): void {
  if (popstateRegistriert || typeof window === "undefined") return;
  popstateRegistriert = true;
  window.addEventListener("popstate", onPopState);
}

function onPopState(event: PopStateEvent): void {
  if (erwartetePops > 0) {
    // Unser eigener Abbau. Danach noch einmal abgleichen: waehrend der Sprung
    // lief, kann eine weitere Ebene geschlossen worden sein.
    erwartetePops -= 1;
    if (erwartetePops === 0) schiebeAusstehende();
    planAbgleich();
    return;
  }

  // Kein Eintrag von uns im Verlauf: echte Navigation, nicht anfassen.
  if (eintraege.length === 0) return;

  const key = (event.state as Record<string, unknown> | null)?.[BACK_STATE_KEY];
  if (typeof key === "string") {
    const index = eintraege.lastIndexOf(key);
    /*
      Schluessel, den wir nicht (mehr) fuehren: Vorwaerts-Taste in einen schon
      verbrauchten Eintrag. Der Verlauf ist dann unseriös — nichts schliessen.
    */
    if (index < 0) return;
    // Alles UEBER dem Eintrag, auf dem wir gelandet sind, ist verbraucht.
    eintraege = eintraege.slice(0, index + 1);
  } else {
    /*
      Ohne Marker gelandet heisst: wir sind VOR unseren Eintraegen — genau der
      Normalfall bei einer offenen Ebene. Ihr Eintrag ist verbraucht, die
      Ebene wird geschlossen, statt die Seite zu verlassen.
    */
    eintraege = [];
  }

  const zuletzt = obersteEbene();
  if (!zuletzt) return;
  const close = offen.get(zuletzt);
  if (!close) return;
  /*
    Erst aus dem Stapel nehmen, dann schliessen: `close()` setzt React-Zustand
    und laeuft ueber den Effect-Cleanup wieder hier herein — der findet die
    Ebene dann nicht mehr und baut keinen zweiten Eintrag ab.
  */
  offen.delete(zuletzt);
  close();
  /*
    Aufraeumen anstossen: Schliesst der Handler die Ebene nicht selbst (in der
    App tut er es ueber React, hier nicht), bleibt sonst ein toter Eintrag
    unter der geschlossenen Ebene stehen.
  */
  planAbgleich();
}

/**
 * Ebene oeffnen. Mehrfaches Oeffnen derselben Ebene (Re-Render, StrictMode,
 * schnelles Auf/Zu) legt KEINEN zweiten Eintrag an.
 */
export function oeffneEbene(key: string, close: () => void): void {
  const warOffen = offen.has(key);
  offen.set(key, close);
  if (warOffen) return;

  const history = geschichte();
  if (!history) return;
  /*
    Dieselbe Ebene wurde gerade geschlossen, ihr Eintrag ist aber noch nicht
    abgebaut (Microtask bzw. laufender Sprung): den Eintrag weiterverwenden,
    statt einen zweiten zu stapeln.
  */
  if (erwartetePops === 0 && eintraege[eintraege.length - 1] === key) return;

  /*
    Ein eigener Sprung laeuft: erst schieben, wenn er gelandet ist. Sonst
    landet der Sprung auf dem neuen Eintrag und der Verlauf passt nicht mehr
    zu den offenen Ebenen (Popup-Pick: Popup zu, Liste auf — im selben Zug).
  */
  if (erwartetePops > 0) {
    ausstehendePushes.push(key);
    return;
  }

  registrierePopstate();
  eintraege.push(key);
  history.pushState({ [BACK_STATE_KEY]: key }, "");
}

/** Nach einem eigenen Sprung: aufgeschobene Eintraege in Oeffnungsreihenfolge schieben. */
function schiebeAusstehende(): void {
  const history = geschichte();
  if (!history) return;
  const keys = ausstehendePushes;
  ausstehendePushes = [];
  registrierePopstate();
  for (const key of keys) {
    // Inzwischen geschlossen oder schon oberster Eintrag: nichts zu tun.
    if (!offen.has(key)) continue;
    if (eintraege[eintraege.length - 1] === key) continue;
    eintraege.push(key);
    history.pushState({ [BACK_STATE_KEY]: key }, "");
  }
}

/**
 * Ebene schliessen (UI, Escape, Zustand von aussen). `close` identifiziert die
 * Registrierung: eine inzwischen neu geoeffnete Ebene bleibt unberuehrt.
 */
export function schliesseEbene(key: string, close: () => void): void {
  if (offen.get(key) !== close) return;
  offen.delete(key);
  planAbgleich();
}

function planAbgleich(): void {
  if (abgleichGeplant) return;
  abgleichGeplant = true;
  queueMicrotask(() => {
    abgleichGeplant = false;
    abgleichen();
  });
}

function abgleichen(): void {
  const history = geschichte();
  if (!history) return;
  // Ein Sprung laeuft: danach uebernimmt `onPopState` den Abgleich.
  if (erwartetePops > 0) return;
  // Aufgeschobene Eintraege nachziehen (falls kein `popstate` mehr kam).
  if (ausstehendePushes.length) schiebeAusstehende();

  const gewuenscht = [...offen.keys()];
  // Wie weit stimmen Verlauf und offene Ebenen von unten ueberein?
  let gemeinsam = 0;
  while (
    gemeinsam < eintraege.length &&
    gemeinsam < gewuenscht.length &&
    eintraege[gemeinsam] === gewuenscht[gemeinsam]
  ) {
    gemeinsam += 1;
  }
  /*
    Eine Ebene UNTER einer noch offenen wurde geschlossen (z. B. Tarife zu,
    waehrend das Detail bleibt). Der Eintrag liegt in der Mitte und laesst
    sich nicht einzeln entfernen — er wird beim Schliessen der Ebene darueber
    mit abgebaut.
  */
  if (gemeinsam < gewuenscht.length) return;

  const abzubauen = eintraege.length - gewuenscht.length;
  if (abzubauen <= 0) return;

  const oberster = eintraege[eintraege.length - 1];
  /*
    Steht der Verlauf nicht mehr auf unserem obersten Eintrag, hat jemand
    anderes navigiert (Next hat einen Eintrag geschoben, echter Seitenwechsel).
    Dann gehoert der Verlauf nicht mehr uns: nichts zurueckgehen, unser Wissen
    verwerfen. Ohne diesen Griff machte der Unmount beim Wechsel zur Landing
    Page die Navigation wieder rueckgaengig.
  */
  if (aktuellerSchluessel() !== oberster) {
    eintraege = [];
    return;
  }

  eintraege = gewuenscht;
  erwartetePops += 1;
  history.go(-abzubauen);
}

/**
 * Nur fuer Tests: Stapel und Zaehler leeren. Der `popstate`-Hoerer bleibt
 * registriert (er haengt am Fenster, nicht am Zustand).
 */
export function backStackZuruecksetzen(): void {
  offen.clear();
  eintraege = [];
  erwartetePops = 0;
  ausstehendePushes = [];
  abgleichGeplant = false;
}
