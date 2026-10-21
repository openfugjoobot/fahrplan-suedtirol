"use client";

import { useMemo, useState } from "react";
import type { Priority } from "@/domain/message";
import { useMessages } from "@/hooks/useMessages";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";

/** Themen-Icons aus dem Meldungstext — nur Anzeige, kein Ersatz für den Titel. */
const TOPIC_ICONS: Array<{ id: IconName; pattern: RegExp }> = [
  { id: "construction", pattern: /baustelle|sperrung|umleitung|bauarbeiten|lavori|deviazione|cantiere/i },
  { id: "traffic-cone", pattern: /haltestelle.*nicht|fermata.*non|ersatzhaltestelle/i },
  { id: "arrow-down-up", pattern: /aufzug|lift|ascensore|barriere/i },
  { id: "cloud-rain", pattern: /wetter|schnee|regen|maltempo|neve/i },
  { id: "snowflake", pattern: /winter|seilbahn.*revision|funivia.*revision/i },
  { id: "megaphone", pattern: /veranstaltung|manifestazione|evento|fest/i },
];

function topicIcon(message: { subject: string; title: string }): IconName | null {
  const haystack = `${message.subject} ${message.title}`;
  return TOPIC_ICONS.find((entry) => entry.pattern.test(haystack))?.id ?? null;
}

const PRIORITY_LABEL: Record<Priority, string> = {
  veryHigh: "sehr hoch",
  high: "hoch",
  normal: "normal",
  low: "niedrig",
  veryLow: "sehr niedrig",
};

/**
 * Verkehrsmeldungen als Fläche über der Karte: Filter-Pills oben,
 * jeder Eintrag aufklappbar, Inhalt aus dem EFA-HTML.
 */
export function MessageList() {
  const { data, error } = useMessages();
  const [openId, setOpenId] = useState<string | null>(null);
  const [onlyImportant, setOnlyImportant] = useState(false);

  const visible = useMemo(() => {
    if (!data) return [];
    return onlyImportant
      ? data.filter((message) => message.priority === "high" || message.priority === "veryHigh")
      : data;
  }, [data, onlyImportant]);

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
        <div className="rounded-[var(--radius-sheet)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sheet)]">
          <p className="text-[13px] text-[var(--ink-muted)]">Lade Verkehrsmeldungen…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col p-2 md:p-4">
      {/* Gleiches Sheet wie Suche/Details, nur mit eigenem Inhalt. */}
      <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col overflow-hidden">
      <Sheet className="max-h-full md:w-full">
        <SheetHeader className="px-4 pt-3 pb-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="font-[family-name:var(--font-display)] text-[17px] font-semibold text-[var(--ink)]">
              Meldungen
            </h1>
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
              {data.length} aktuelle Meldungen der STA
            </p>
          </div>
        </SheetHeader>

        <div className="flex gap-1.5 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setOnlyImportant(false)}
            aria-pressed={!onlyImportant}
            className={
              onlyImportant
                ? "h-9 rounded-[var(--radius-pill)] border border-[var(--line)] px-3 text-[13px] text-[var(--ink-muted)]"
                : "h-9 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-3 text-[13px] font-semibold text-[var(--brand-strong)]"
            }
          >
            Alle ({data.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyImportant(true)}
            aria-pressed={onlyImportant}
            className={
              onlyImportant
                ? "h-9 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-3 text-[13px] font-semibold text-[var(--brand-strong)]"
                : "h-9 rounded-[var(--radius-pill)] border border-[var(--line)] px-3 text-[13px] text-[var(--ink-muted)]"
            }
          >
            Wichtig
          </button>
        </div>

        <SheetBody className="px-2 pb-3">
          {visible.length === 0 && (
            <p className="px-3 py-6 text-[13px] text-[var(--ink-muted)]">Keine Meldungen in dieser Auswahl.</p>
          )}

          {visible.map((message) => {
            const open = openId === message.id;
            const important = message.priority === "high" || message.priority === "veryHigh";

            return (
              <article key={message.id} className="border-b border-[var(--line)] last:border-b-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : message.id)}
                  className="flex min-h-11 w-full items-start gap-2.5 rounded-[var(--radius-field)] px-2 py-3 text-left hover:bg-[var(--canvas)]"
                >
                  {topicIcon(message) ? (
                    <Icon
                      name={topicIcon(message)!}
                      size={16}
                      className="mt-0.5 shrink-0"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-2 shrink-0 rounded-full"
                      style={{ background: important ? "var(--cancel)" : "var(--ink-muted)" }}
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-[var(--ink)]">{message.subject}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
                      {important && (
                        <span className="rounded-[var(--radius-badge)] bg-[var(--delay-soft)] px-1.5 py-0.5 font-bold text-[var(--delay)]">
                          {PRIORITY_LABEL[message.priority]}
                        </span>
                      )}
                      {message.lines.slice(0, 4).map((line) => (
                        <span
                          key={line}
                          className="rounded-[var(--radius-badge)] bg-[var(--canvas)] px-1.5 py-0.5 font-semibold text-[var(--ink)]"
                        >
                          {line}
                        </span>
                      ))}
                    </span>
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
    </div>
  );
}
