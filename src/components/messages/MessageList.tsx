"use client";

import { useMemo, useState } from "react";
import { useT } from "@/i18n/provider";
import type { Priority, TrafficMessage } from "@/domain/message";
import { useMessages } from "@/hooks/useMessages";
import { Icon } from "@/components/ui/Icon";
import { messageIcon } from "./messageIcon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { SHEET_HEAD } from "@/lib/sheetMarkers";
import { DragSheet } from "@/components/ui/DragSheet";
import { ListLoading } from "@/components/ui/ListLoading";
import { InputField } from "@/components/ui/InputField";
import type { SheetSnap } from "@/lib/sheetGeometry";

/*
  Das Icon einer Meldung kommt aus EFAs `type` (stopInfo/stopBlocking/lineInfo/
  lineBlocking) — siehe messageIcon.ts. Hier wurde vorher über Wortlisten
  geraten; die Einteilung liefert der Server.
*/

/** Katalogschluessel je Prioritaet — die Anzeige laeuft ueber `t()`. */
const PRIORITY_KEY: Record<Priority, Parameters<ReturnType<typeof useT>>[0]> = {
  veryHigh: "messages.priorityVeryHigh",
  high: "messages.priorityHigh",
  normal: "messages.priorityNormal",
  low: "messages.priorityLow",
  veryLow: "messages.priorityVeryLow",
};

/** Farbe des linken Randes: wichtige Meldungen fallen am Rand auf, nicht im Text. */
export function priorityEdge(priority: Priority): string {
  return priority === "high" || priority === "veryHigh" ? "var(--delay)" : "transparent";
}

/** Rang für die Sortierung: hohe Priorität zuerst. */
/**
 * Abstand der Gültigkeit zu heute in Tagen: |Anfang − heute| + |Ende − heute|.
 * Fehlt ein Rand (offene Gültigkeit), zählt er als 0 — die Meldung gilt dann
 * als „läuft jetzt" und steht oben. Mit Ivan abgestimmt (25.10.).
 */
export function windowDistance(
  message: { validFrom?: string; validTo?: string },
  todayIso: string,
): number {
  const day = 86_400_000;
  const base = Date.parse(`${todayIso}T00:00:00Z`);
  const away = (iso?: string) => {
    if (!iso) return 0;
    const t = Date.parse(`${iso}T00:00:00Z`);
    return Number.isNaN(t) ? 0 : Math.abs(Math.round((t - base) / day));
  };
  return away(message.validFrom) + away(message.validTo);
}

const PRIORITY_RANK: Record<Priority, number> = {
  veryHigh: 0,
  high: 1,
  normal: 2,
  low: 3,
  veryLow: 4,
};

/** ISO-Datum ("2026-08-29") in deutsches Kurzformat. */
function formatDay(iso?: string): string | null {
  if (!iso) return null;
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return null;
  return `${day}.${month}.${year.slice(2)}`;
}

/** Gültigkeitszeitraum als Text: "ab 29.08.26", "bis 31.07.27" oder Spanne. */
function validityLabel(message: TrafficMessage, t: ReturnType<typeof useT>): string | null {
  const from = formatDay(message.validFrom);
  const to = formatDay(message.validTo);
  if (from && to) return `${from} – ${to}`;
  if (from) return t("messages.validFrom", { date: from });
  if (to) return t("messages.validUntil", { date: to });
  return null;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Verkehrsmeldungen im selben Sheet wie Suche und Details: nur Suchfeld
 * (Liniennummer oder Freitext), sortiert nach Priorität, dann nach Nähe der
 * Gültigkeit zu heute. Die frueheren Filter (Alle/Wichtig/Heute) sind
 * entfernt (Wunsch 18.12.).
 */
export function MessageList({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { data, error } = useMessages();
  /*
    Stufe wie bei Liste und Detail: offen startet es ganz (man liest Meldungen),
    am Griff laesst es sich auf peek ziehen. Beim Schliessen wird die Ansicht
    ausgehaengt, beim naechsten Oeffnen steht sie wieder auf full.
  */
  const [snap, setSnap] = useState<SheetSnap>("full");
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const today = todayIso();

  const visible = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();

    return data
      .filter((message) => {
        if (!needle) return true;
        // Suche über Linien, Betreff und Text — Liniennummern treffen exakt.
        // HTML-Text einbeziehen: Stichworte wie "Seilbahn" stehen oft nur im Inhalt.
        const plain = message.html.replace(/<[^>]*>/g, " ");
        const haystack = `${message.subject} ${message.title} ${message.lines.join(" ")} ${plain}`.toLowerCase();
        return haystack.includes(needle);
      })
      .sort((a, b) => {
        // 1. Prioritätsstufe abwärts (veryHigh zuerst).
        const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (byPriority !== 0) return byPriority;
        /*
          2. Gültigkeitsfenster, das HEUTE am nächsten liegt, zuerst:
          |Anfang − heute| + |Ende − heute| in Tagen, aufsteigend.
          `sort` ist stabil — bei gleicher Summe bleibt EFAs Reihenfolge.
        */
        return windowDistance(a, today) - windowDistance(b, today);
      });
  }, [data, query, today]);

  if (error) {
    return (
      <div className="p-2 md:p-4">
        <div className="rounded-[var(--radius-sheet)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sheet)]">
          <p className="text-sm font-semibold text-[var(--cancel)]">{t("messages.unavailable")}</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">{(error as Error).message}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-2 md:p-4">
        <div className="rounded-[var(--radius-sheet)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sheet)]">
          <ListLoading label={t("messages.loading")} rows={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col md:absolute md:left-6 md:top-4 md:bottom-4 md:h-auto md:w-[420px] md:p-0">
      {/*
        Meldungen öffnen gleich ganz (full): man liest sie, man scrollt nicht
        erst suchend. Mobil dasselbe Bottom-Sheet wie Liste und Details, oben
        endet es unter der Suchmaske. Desktop bleibt es die Karte in der Mitte.
      */}
      <DragSheet
        snap={snap}
        onSnapSettled={setSnap}
        className="md:static md:h-auto"
        /*
          Griff wie bei den uebrigen Blaettern. Er fehlte hier, deshalb liessen
          sich die Meldungen nicht ziehen — man musste die Stufe ueber den
          Inhalt umschalten.
        */
        handle
        /*
          `noMask`: das Blatt rechnet gegen die Topbar statt gegen die
          Suchmaske.

          Der Grund von 27.10. (X-Knopf lag unter der Suchkarte) ist entfallen:
          seit 31.10. wird die Suchmaske bei offenen Meldungen ausgeblendet.
          Ohne `noMask` rechnete das Blatt weiter mit `--chrome-top` — dem
          Abstand Topbar PLUS Maske — und endete damit einen halben Bildschirm
          zu tief (gemeldet 31.10.: „so hoch wie die Suchmaske sonst wäre").
        */
        noMask
        onInteract={() => setSnap("full")}
        // Standardabstand oben (8 px, wie unten) — die Suchmaske fehlt hier ja.
      >
      <div className="flex w-full min-h-0 flex-1 flex-col overflow-hidden">
        <Sheet role="dialog" ariaLabel={t("messages.title")} className="max-h-full md:w-full" onClose={onClose}>
          <SheetHeader {...{ [SHEET_HEAD]: "" }} className="px-4 pt-3 pb-2.5">
            <div className="min-w-0 flex-1">
              <h1 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)]">{t("messages.title")}</h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("messages.closeAria")}
              title={t("messages.close")}
              className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
            >
              <Icon name="x" size={18} />
            </button>
          </SheetHeader>

          <div className="px-3 pt-2.5 pb-2.5">
            {/* Dasselbe Eingabefeld-CSS wie in Suchmaske und Schnellwahl. */}
            <InputField
              bare
              type="search"
              name="messages-search"
              inputMode="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery("")}
              placeholder={t("messages.searchPlaceholder")}
              aria-label={t("messages.searchAria")}
            />
          </div>

          <SheetBody className="px-2 pb-3">
            {visible.length === 0 && (
              <p className="px-3 py-6 text-sm text-[var(--ink-muted)]">{t("messages.empty")}</p>
            )}

            {visible.map((message) => {
              const open = openId === message.id;
              const important = message.priority === "high" || message.priority === "veryHigh";
              const validity = validityLabel(message, t);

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
                    <Icon name={messageIcon(message.type)} size={16} className="mt-0.5 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[var(--ink)]">{message.subject}</span>
                      {important && (
                        <span className="sr-only">
                          {t("messages.priority", { level: t(PRIORITY_KEY[message.priority]) })}
                        </span>
                      )}
                      {/* Linien und Gültigkeit in zwei Zeilen: zusammen umgebrochen
                          war nicht mehr erkennbar, was zur Meldung gehört. */}
                      {message.lines.length > 0 && (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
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
                        <span className="mt-1 flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                          <Icon name="calendar" size={11} />
                          {validity}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" className="mt-0.5 text-[var(--ink-muted)]">
                      <Icon name="chevron-down" size={16} className="fp-chevron" data-open={open ? "true" : "false"} />
                    </span>
                  </button>

                  {/* Auf-/Zuklappen animiert, in beide Richtungen. */}
                  <div className="fp-disclosure" data-open={open ? "true" : "false"}>
                    <div>
                      <div
                        className="px-2 pb-4 pt-1 text-sm leading-relaxed text-[var(--ink)] [&_a]:text-[var(--brand)] [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-2"
                        // provider-authored HTML from EFA (same source the original renders)
                        dangerouslySetInnerHTML={{ __html: message.html }}
                      />
                    </div>
                  </div>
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
