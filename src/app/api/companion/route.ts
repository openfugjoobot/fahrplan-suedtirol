import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LOCALES, type Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { localeFromRequest, noStoreJson, validationError } from "@/lib/http";
import {
  companionKey,
  createCompanionStore,
} from "@/server/companion/store";

export const dynamic = "force-dynamic";

const StopRef = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  platform: z.string().nullable().optional(),
  planned: z.string().nullable().optional(),
  coords: z.string().optional(),
});

const Leg = z.object({
  index: z.number().int().min(0).max(20),
  line: z.string().min(1),
  direction: z.string(),
  product: z.string(),
  mot: z.string().optional(),
  modeType: z.string().optional(),
  code: z.string().optional(),
  symbol: z.string().optional(),
  walk: z.boolean().optional(),
  path: z.string().max(200_000).optional(),
  tripKey: z.string().optional(),
  lineStateless: z.string().optional(),
  date: z.string().optional(),
  from: StopRef,
  to: StopRef,
  /** Alle Halte der Etappe (optional; aeltere Plaene haben sie nicht). */
  stops: z.array(StopRef).max(200).optional(),
});

const Plan = z.object({
  id: z.string().min(1).max(120),
  createdAt: z.number(),
  origin: z.object({ id: z.string().optional(), name: z.string().min(1) }),
  destination: z.object({ id: z.string().optional(), name: z.string().min(1) }),
  legs: z.array(Leg).min(1).max(8),
  leadMinutes: z.number().min(0).max(60),
  alightStopsBefore: z.number().int().min(0).max(10),
  noticeKeys: z.array(z.string()).max(80),
});

const State = z.object({
  planId: z.string().min(1),
  phase: z.enum(["before-boarding", "riding", "waiting-transfer", "done", "cancelled"]),
  legIndex: z.number().int().min(0).max(20),
  progressIndex: z.number().int().min(0).max(500),
  lastFromDistanceM: z.number().nullable(),
  lastToDistanceM: z.number().nullable(),
  lastDelayMin: z.number().nullable(),
  lastArrivalMin: z.number().nullable(),
  sent: z.record(z.string(), z.number()),
  updatedAt: z.number(),
  revision: z.number().int().min(0),
});

const Register = z.object({
  endpoint: z.string().url(),
  locale: z.enum(LOCALES),
  plan: Plan,
  state: State,
});

const Patch = z.object({
  endpoint: z.string().url(),
  state: State,
});

const Remove = z.object({
  endpoint: z.string().url(),
  planId: z.string().min(1).optional(),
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
export async function POST(request: NextRequest) {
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
    const store = createCompanionStore();
    const now = Date.now();
    await store.saveJourney(companionKey(endpoint), {
      plan,
      state,
      locale: journeyLocale,
      createdAt: now,
      updatedAt: now,
      clientSeenAt: now,
      lastEvaluatedAt: 0,
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Phasenwechsel oder Korrektur vom Geraet uebernehmen. */
export async function PATCH(request: NextRequest) {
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
    const store = createCompanionStore();
    const key = companionKey(parsed.data.endpoint);
    const data = await store.read();
    const journey = data.journeys[key];
    if (journey && journey.plan.id === parsed.data.state.planId) {
      journey.state = parsed.data.state;
      journey.updatedAt = Date.now();
      journey.clientSeenAt = Date.now();
      await store.write(data);
    }
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Begleiter beenden (oder eine einzelne Fahrt entfernen). */
export async function DELETE(request: NextRequest) {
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
    const store = createCompanionStore();
    await store.deleteJourney(companionKey(parsed.data.endpoint), parsed.data.planId);
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}
