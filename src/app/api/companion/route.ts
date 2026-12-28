import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LOCALES, type Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { localeFromRequest, noStoreJson, validationError } from "@/lib/http";
import {
  registerJourney,
  removeJourney,
  updateJourneyState,
} from "@/server/companion/syncUseCase";
import { withStats } from "@/server/stats/withStats";
import { trackCompanion } from "@/server/stats/track";

export const dynamic = "force-dynamic";

const StopRef = z.object({
  id: z.string().max(64).optional(),
  name: z.string().min(1).max(200),
  platform: z.string().max(20).nullable().optional(),
  planned: z.string().max(20).nullable().optional(),
  coords: z.string().max(40).optional(),
});

/*
  Textfelder sind begrenzt, weil alles hier im Begleiter-Store landet und der
  Endpunkt ohne Anmeldung schreibbar ist. `path` behaelt seine grosszuegige
  Grenze: das ist die Fahrspur einer Etappe, gemessen bis 31 KB.
*/
const Leg = z.object({
  index: z.number().int().min(0).max(20),
  line: z.string().min(1).max(120),
  direction: z.string().max(200),
  product: z.string().max(120),
  mot: z.string().max(20).optional(),
  modeType: z.string().max(20).optional(),
  code: z.string().max(20).optional(),
  symbol: z.string().max(40).optional(),
  walk: z.boolean().optional(),
  path: z.string().max(200_000).optional(),
  tripKey: z.string().max(120).optional(),
  lineStateless: z.string().max(120).optional(),
  date: z.string().max(20).optional(),
  from: StopRef,
  to: StopRef,
  /** Alle Halte der Etappe (optional; aeltere Plaene haben sie nicht). */
  stops: z.array(StopRef).max(200).optional(),
});

const Plan = z.object({
  id: z.string().min(1).max(120),
  createdAt: z.number(),
  origin: z.object({ id: z.string().max(64).optional(), name: z.string().min(1).max(200) }),
  destination: z.object({ id: z.string().max(64).optional(), name: z.string().min(1).max(200) }),
  legs: z.array(Leg).min(1).max(8),
  leadMinutes: z.number().min(0).max(60),
  alightStopsBefore: z.number().int().min(0).max(10),
  noticeKeys: z.array(z.string().max(200)).max(80),
});

const State = z.object({
  planId: z.string().min(1).max(120),
  phase: z.enum(["before-boarding", "riding", "waiting-transfer", "done", "cancelled"]),
  legIndex: z.number().int().min(0).max(20),
  progressIndex: z.number().int().min(0).max(500),
  lastFromDistanceM: z.number().nullable(),
  lastToDistanceM: z.number().nullable(),
  lastDelayMin: z.number().nullable(),
  lastArrivalMin: z.number().nullable(),
  /*
    Erledigte Ereignisse. Ohne Grenze koennte ein Aufrufer hier zehntausend
    Eintraege unterbringen und den Begleiter-Datensatz damit fuellen — der
    Endpunkt ist ohne Anmeldung schreibbar.
  */
  sent: z
    .record(z.string().max(200), z.number())
    .refine((eintraege) => Object.keys(eintraege).length <= 300, "zu viele Ereignisse"),
  updatedAt: z.number(),
  revision: z.number().int().min(0),
});

const Register = z.object({
  endpoint: z.string().url().max(2000),
  locale: z.enum(LOCALES),
  plan: Plan,
  state: State,
});

const Patch = z.object({
  endpoint: z.string().url().max(2000),
  state: State,
});

const Remove = z.object({
  endpoint: z.string().url().max(2000),
  planId: z.string().min(1).max(120).optional(),
});

function internalError(error: unknown, locale: Locale): NextResponse {
  console.error("companion api error", error);
  return NextResponse.json(
    { code: "internal", message: getMessages(locale)["error.unexpected"] },
    { status: 500 },
  );
}

/**
 * Fahrt am Push-Abo anmelden. Der Schluessel ist der SHA-256 des Endpunkts —
 * derselbe wie bei den Abos, aber in einem eigenen Store, damit der
 * Meldungs-Versand ihn nicht ueberschreibt.
 */
async function handlePost(request: NextRequest) {
  const locale = localeFromRequest(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return validationError(Register.safeParse({}).error!, locale);
  }
  const parsed = Register.safeParse(body);
  if (!parsed.success) return validationError(parsed.error, locale);
  const { endpoint, plan, state, locale: journeyLocale } = parsed.data;
  if (state.planId !== plan.id) {
    return validationError(Register.safeParse({}).error!, locale);
  }
  try {
    await registerJourney({ endpoint, plan, state, locale: journeyLocale });
    trackCompanion("start");
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Phasenwechsel oder Korrektur vom Geraet uebernehmen. */
async function handlePatch(request: NextRequest) {
  const locale = localeFromRequest(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return validationError(Patch.safeParse({}).error!, locale);
  }
  const parsed = Patch.safeParse(body);
  if (!parsed.success) return validationError(parsed.error, locale);
  try {
    await updateJourneyState(parsed.data.endpoint, parsed.data.state);
    const phase = parsed.data.state.phase;
    trackCompanion(phase === "done" ? "finish" : phase === "cancelled" ? "cancel" : "update");
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Begleiter beenden (oder eine einzelne Fahrt entfernen). */
async function handleDelete(request: NextRequest) {
  const locale = localeFromRequest(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return validationError(Remove.safeParse({}).error!, locale);
  }
  const parsed = Remove.safeParse(body);
  if (!parsed.success) return validationError(parsed.error, locale);
  try {
    await removeJourney(parsed.data.endpoint, parsed.data.planId);
    trackCompanion("stop");
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

export const POST = withStats("companion", handlePost);
export const PATCH = withStats("companion", handlePatch);
export const DELETE = withStats("companion", handleDelete);
