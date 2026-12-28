import type { Locale } from "@/i18n/config";
import type { CompanionPlan, CompanionState } from "@/domain/companion";
import { companionKey, createCompanionStore, type StoredCompanion } from "./store";

/**
 * Die drei Schreibvorgaenge des Fahrtbegleiters, die das Geraet ausloest:
 * anmelden, Phasenwechsel melden, abmelden.
 * Vorher stand das in `app/api/companion/route.ts` (174 Zeilen mit Zod und
 * Store-Zugriff in einem). Nach `AGENTS.md` gehoert in die Route nur
 * Zod-Parsing → ein Use-Case → `cachedJson`; hier ist es eingeloest.
 * Der Schluessel ist der SHA-256 des Push-Endpunkts — derselbe wie bei den
 * Abos, aber in einem eigenen Store, damit der Meldungs-Versand ihn nicht
 * ueberschreibt (ADR 0007).
 */

export interface JourneyRegistration {
  endpoint: string;
  locale: Locale;
  plan: CompanionPlan;
  state: CompanionState;
}

/** Fahrt am Push-Abo anmelden (Gerät schickt Plan und Stand). */
export async function registerJourney(registration: JourneyRegistration): Promise<void> {
  const store = createCompanionStore();
  const now = Date.now();
  await store.saveJourney(companionKey(registration.endpoint), {
    plan: registration.plan,
    state: registration.state,
    locale: registration.locale,
    createdAt: now,
    updatedAt: now,
    clientSeenAt: now,
    /*
      `lastEvaluatedAt: 0` heisst: noch nie vom Server ausgewertet. Der
      Minutentakt holt die Fahrt damit beim naechsten Lauf auf.
    */
    lastEvaluatedAt: 0,
  } satisfies StoredCompanion);
}

/**
 * Phasenwechsel oder Korrektur vom Geraet uebernehmen.
 * Frisch lesen und nur schreiben, wenn die Fahrt noch dieselbe ist — sonst
 * ueberschriebe eine spaete Meldung einen bereits ersetzten Plan.
 */
export async function updateJourneyState(
  endpoint: string,
  state: CompanionState,
): Promise<void> {
  const store = createCompanionStore();
  const key = companionKey(endpoint);
  const data = await store.read();
  const journey = data.journeys[key];
  if (!journey || journey.plan.id !== state.planId) return;
  /*
    Ein verspaeteter PATCH darf einen neueren Stand nicht ueberschreiben.

    Der Zustand kommt als Ganzes vom Geraet, inklusive `sent` — der Liste der
    bereits gemeldeten Ereignisse. Ueberschriebe ein alter Stand den neuen,
    stuende `sent` auf dem alten Wert und dieselben Meldungen gingen erneut
    raus. `revision` zaehlt bei jeder Auswertung hoch (Reducer), ist also der
    Vergleichsmassstab: kleiner heisst aelter, gleicher Stand ist der
    Normalfall.
  */
  if (state.revision < journey.state.revision) return;
  const now = Date.now();
  journey.state = state;
  journey.updatedAt = now;
  journey.clientSeenAt = now;
  await store.write(data);
}

/** Begleiter beenden — oder nur eine einzelne Fahrt entfernen. */
export async function removeJourney(endpoint: string, planId?: string): Promise<void> {
  await createCompanionStore().deleteJourney(companionKey(endpoint), planId);
}
