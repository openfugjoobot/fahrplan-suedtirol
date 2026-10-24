"use client";

import { useMemo, useState } from "react";
import type { Priority, TrafficMessage } from "@/domain/message";
import { useMessages } from "@/hooks/useMessages";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { DragSheet } from "@/components/ui/DragSheet";
import { ListLoading } from "@/components/ui/ListLoading";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { cn } from "@/lib/cn";

/**
 * Themen-Icons aus dem Meldungstext — nur Anzeige, kein Ersatz für den Titel.
 *
 * Die Muster greifen absichtlich breit (auch Wortstämme: „aufz" trifft Aufzug
 * UND Aufzüge, „verspät" trifft Verspätung/Verspätungen). Vorher fiel ein
 * Viertel der Meldungen durch und stand als nackte Kugel da — meist
 * Fahrplanänderungen, Haltestellen-Verlegungen und Verspätungen, also genau die
 * Themen, die jetzt eigene Muster haben. Bleibt nichts übrig, zeigt „info" an,
 * dass es eine allgemeine Meldung ist.
 */
const TOPIC_ICONS: Array<{ id: IconName; pattern: RegExp }> = [
  { id: "construction", pattern: /arbeiten|bauarbeiten|baustelle|sperr|umleitung|lavori|deviazione|cantiere/i },
  { id: "map-pin", pattern: /haltestell|haltenstell|fermata|verlegt|verschoben/i },
  { id: "arrow-down-up", pattern: /aufz|ascensore|lift|barriere|rampe/i },
  { id: "timer", pattern: /verspät|verspaet|ritard|verzöger/i },
  { id: "clock", pattern: /fahrplan|orario|streckenänderung/i },
  { id: "cloud-rain", pattern: /wetter|schnee|regen|maltempo|neve/i },
  { id: "snowflake", pattern: /winter|revision/i },
  { id: "info", pattern: /entwertung|ticket|tarif|südtirolmobil pass/i },
  { id: "megaphone", pattern: /veranstaltung|manifestazione|evento|fest/i },
];

/** Exportiert, damit die Zuordnung gegen echte Meldungstitel geprüft werden kann. */
export function topicIcon(message: { subject: string; title: string }): IconName {
  const haystack = `${message.subject} ${message.title}`;
  return TOPIC_ICONS.find((entry) => entry.pattern.test(haystack))?.id ?? "info";
}

const PRIORITY_LABEL: Record<Priority, string> = {
  veryHigh: "sehr hoch",
  high: "hoch",
  normal: "normal",
  low: "niedrig",
  veryLow: "sehr niedrig",
};

/** Farbe des linken Randes: wichtige Meldungen fallen am Rand auf, nicht im Text. */
export function priorityEdge(priority: Priority): string {
  return priority === "high" || priority === "veryHigh" ? "var(--delay)" : "transparent";
}

/** Rang für die Sortierung: hohe Priorität zuerst. */
const PRIORITY_RANK: Record<Priority, number> = {
  veryHigh: 0,
  high: 1,
  normal: 2,
  low: 3,
  veryLow: 4,
};

type PriorityFilter = "all" | "important";

/** ISO-Datum ("2026-08-29") in deutsches Kurzformat. */
function formatDay(iso?: string): string | null {
  if (!iso) return null;
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return null;
  return `${day}.${month}.${year.slice(2)}`;
}

/** Gültigkeitszeitraum als Text: "ab 29.08.26", "bis 31.07.27" oder Spanne. */
function validityLabel(message: TrafficMessage): string | null {
  const from = formatDay(message.validFrom);
  const to = formatDay(message.validTo);
  if (from && to) return `${from} – ${to}`;
  if (from) return `ab ${from}`;
  if (to) return `bis ${to}`;
  return null;
}

/** Gilt die Meldung heute? (ohne Grenzen: ja) */
function validToday(message: TrafficMessage, today: string): boolean {
  if (message.validFrom && message.validTo) return message.validFrom <= today && today <= message.validTo;
  if (message.validFrom) return message.validFrom <= today;
  if (message.validTo) return today <= message.validTo;
  return true;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Verkehrsmeldungen im selben Sheet wie Suche und Details: Suchfeld
 * (Liniennummer oder Freitext), Prioritätsfilter, nur heute gültige,
 * sortiert nach Priorität und Gültigkeitsbeginn.
 */
export function MessageList({ onClose }: { onClose: () => void }) {
  const { data, error } = useMessages();
  /*
    Stufe wie bei Liste und Detail: offen startet es ganz (man liest Meldungen),
    am Griff laesst es sich auf peek ziehen. Beim Schliessen wird die Ansicht
    ausgehaengt, beim naechsten Oeffnen steht sie wieder auf full.
  */
  const [snap, setSnap] = useState<SheetSnap>("full");
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState<PriorityFilter>("all");
  const [onlyToday, setOnlyToday] = useState(false);

  const today = todayIso();

  const visible = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();

    return data
      .filter((message) => {
        if (priority === "important" && !(message.priority === "high" || message.priority === "veryHigh")) {
          return false;
        }
        if (onlyToday && !validToday(message, today)) return false;
        if (!needle) return true;
        // Suche über Linien, Betreff und Text — Liniennummern treffen exakt.
        // HTML-Text einbeziehen: Stichworte wie "Seilbahn" stehen oft nur im Inhalt.
        const plain = message.html.replace(/<[^>]*>/g, " ");
        const haystack = `${message.subject} ${message.title} ${message.lines.join(" ")} ${plain}`.toLowerCase();
        return haystack.includes(needle);
      })
      .sort((a, b) => {
        const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (byPriority !== 0) return byPriority;
        // Innerhalb derselben Priorität: frühester Gültigkeitsbeginn zuerst.
        return (a.validFrom ?? "9999").localeCompare(b.validFrom ?? "9999");
      });
  }, [data, query, priority, onlyToday, today]);

  if (error) {
    return (
      <div className="p-2 md:p-4">
        <div className="rounded-[var(--radius-sheet)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sheet)]">
          <p className="text-[14px] font-semibold text-[var(--cancel)]">Meldungen gerade nicht erreichbar</p>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">{(error as Error).message}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-2 md:p-4">
        <div className="rounded-[var(--radius-sheet)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sheet)]">
          <ListLoading label="Meldungen werden geladen" rows={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col md:p-4">
      {/*
        Meldungen öffnen gleich ganz (full): man liest sie, man scrollt nicht
        erst suchend. Mobil dasselbe Bottom-Sheet wie Liste und Details, oben
        endet es unter der Suchmaske. Desktop bleibt es die Karte in der Mitte.
      */}
      <DragSheet
        snap={snap}
        onSnapSettled={setSnap}
        /* Über allem: kein anderes Sheet darf darueber liegen. */
        className="messages-sheet z-50 md:static md:h-auto"
        /*
          Ausnahme: über den Meldungen liegt KEINE Suchmaske, also darf es bei
          full bis unter die Kopfzeile laufen — mit demselben Abstand wie die
          anderen Sheets (8 px), sonst klebt es an der Navigationsleiste. Vorher
          fehlte dieser Rueckruf, deshalb blieb es auf peek kleben, wenn man
          nicht genau den Griff traf.
        */
        onInteract={() => setSnap("full")}
        // Standardabstand oben (8 px, wie unten) — die Suchmaske fehlt hier ja.
      >
      <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col overflow-hidden">
        <Sheet className="max-h-full md:w-full">
          <SheetHeader data-sheet-head className="px-4 pt-3 pb-2.5">
            <div className="min-w-0 flex-1">
              <h1 className="font-[family-name:var(--font-display)] text-[17px] font-semibold text-[var(--ink)]">
                Meldungen
              </h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Meldungen schließen"
              title="Schließen"
              className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
            >
              <Icon name="x" size={18} />
            </button>
          </SheetHeader>

          <div className="px-3 pt-2.5">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Linie oder Stichwort…"
              aria-label="Meldungen durchsuchen"
              className="h-10 w-full rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] outline-none focus:border-[var(--brand)]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 px-3 py-2.5">
            <button
              type="button"
              onClick={() => setPriority("all")}
              aria-pressed={priority === "all"}
              className={cn(
                "h-9 rounded-[var(--radius-pill)] border px-3 text-[13px]",
                priority === "all"
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]"
                  : "border-[var(--line)] text-[var(--ink-muted)]",
              )}
            >
              Alle
            </button>
            <button
              type="button"
              onClick={() => setPriority("important")}
              aria-pressed={priority === "important"}
              className={cn(
                "h-9 rounded-[var(--radius-pill)] border px-3 text-[13px]",
                priority === "important"
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]"
                  : "border-[var(--line)] text-[var(--ink-muted)]",
              )}
            >
              Wichtig
            </button>
            <button
              type="button"
              onClick={() => setOnlyToday((current) => !current)}
              aria-pressed={onlyToday}
              className={cn(
                "h-9 rounded-[var(--radius-pill)] border px-3 text-[13px]",
                onlyToday
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]"
                  : "border-[var(--line)] text-[var(--ink-muted)]",
              )}
            >
              heute
            </button>
          </div>

          <SheetBody className="px-2 pb-3">
            {visible.length === 0 && (
              <p className="px-3 py-6 text-[13px] text-[var(--ink-muted)]">Keine Meldungen in dieser Auswahl.</p>
            )}

            {visible.map((message) => {
              const open = openId === message.id;
              const important = message.priority === "high" || message.priority === "veryHigh";
              const validity = validityLabel(message);

              return (
                <article
                  key={message.id}
                  /*
                    Wichtige Meldungen zeigen ihre Priorität als Rand links, nicht
                    als Wort im Text. Für Screenreader bleibt sie als Text da.
                  */
                  style={{ borderLeftColor: priorityEdge(message.priority) }}
                  className="border-b border-l-[3px] border-b-[var(--line)] border-l-transparent last:border-b-0"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : message.id)}
                    className="flex min-h-11 w-full items-start gap-2.5 rounded-[var(--radius-field)] px-2 py-3 text-left hover:bg-[var(--canvas)]"
                  >
                    <Icon name={topicIcon(message)} size={16} className="mt-0.5 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[var(--ink)]">{message.subject}</span>
                      {important && <span className="sr-only">Priorität {PRIORITY_LABEL[message.priority]}</span>}
                      {/* Linien und Gültigkeit in zwei Zeilen: zusammen umgebrochen
                          war nicht mehr erkennbar, was zur Meldung gehört. */}
                      {message.lines.length > 0 && (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
                          {message.lines.slice(0, 4).map((line) => (
                            <span
                              key={line}
                              className="rounded-[var(--radius-badge)] bg-[var(--canvas)] px-1.5 py-0.5 font-semibold text-[var(--ink)]"
                            >
                              {line}
                            </span>
                          ))}
                        </span>
                      )}
                      {/* Gültigkeit sofort sichtbar, nicht erst beim Aufklappen. */}
                      {validity && (
                        <span className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                          <Icon name="calendar" size={11} />
                          {validity}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" className="mt-0.5 text-[var(--ink-muted)]">
                      <Icon name="chevron-down" size={16} className={open ? "rotate-180" : ""} />
                    </span>
                  </button>

                  {open && (
                    <div
                      className="px-2 pb-4 pt-1 text-[13px] leading-relaxed text-[var(--ink)] [&_a]:text-[var(--brand)] [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-2"
                      // provider-authored HTML from EFA (same source the original renders)
                      dangerouslySetInnerHTML={{ __html: message.html }}
                    />
                  )}
                </article>
              );
            })}
          </SheetBody>
        </Sheet>
      </div>
      </DragSheet>
    </div>
  );
}
