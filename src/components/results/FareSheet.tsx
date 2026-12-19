"use client";

import { useMemo, useState } from "react";
import { useLocale, useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { SHEET_HEAD } from "@/lib/sheetMarkers";
import { DragSheet } from "@/components/ui/DragSheet";
import type { SheetSnap } from "@/lib/sheetGeometry";
import type { FareKind, FareTicket } from "@/domain/fare";
import { formatPrice, type FareChoice } from "@/hooks/useFares";
import { cn } from "@/lib/cn";

/**
 * Gruppen in der Anzeige. Der Suedtirol-Pass und die Familienvariante sind
 * zwei getrennte Tarifwelten — in einer sortierten Liste standen sie vorher
 * abwechselnd da und liessen sich nicht vergleichen.
 */
const GRUPPEN: Array<{ id: FareKind; titel: Parameters<ReturnType<typeof useT>>[0] }> = [
  { id: "single", titel: "fare.groupSingle" },
  { id: "day", titel: "fare.groupDay" },
  { id: "pass", titel: "fare.groupPass" },
  { id: "family", titel: "fare.groupFamily" },
  { id: "other", titel: "fare.groupOther" },
];

/** Stufe aus dem Namen lesen: "… Pass Flex - 3" -> 3. */
function stufe(name: string): number | null {
  const m = /-\s*(\d+)\s*$/.exec(name);
  return m ? Number(m[1]) : null;
}

/** Namen fuer die Anzeige kuerzen: Markenpraefix weg. */
function kurz(name: string): string {
  return name
    .replace(/^südtirolmobil\s*/i, "")
    .replace(/^altoadigemobilità\s*/i, "")
    .replace(/^south tyrol\s*/i, "")
    .trim();
}

interface Props {
  onClose: () => void;
  tickets: FareTicket[];
  /** Gewaehlter Fahrschein fuer die Detailzeile. */
  choice: FareChoice;
  onChoice: (choice: FareChoice) => void;
  /** Verbindung als Kopfzeile, z. B. "05:45 – 06:31". */
  title?: string;
  /** Beim Beruehren des Blattes: z. B. die Suchkarte schliessen. */
  onSheetTouch?: () => void;
}

/**
 * Alle Tarife einer Verbindung, nach Gruppen getrennt.
 *
 * Der Stern setzt den Fahrschein, der kuenftig in der Verbindungs-Detailzeile
 * steht — wie die Favoriten bei den Haltestellen. Gespeichert wird die
 * Kombination aus Art und Stufe, damit „Pass Flex 3" auch die 3 meint.
 */
export function FareSheet({ onClose, tickets, choice, onChoice, title, onSheetTouch }: Props) {
  const t = useT();
  const locale = useLocale();
  const [snap, setSnap] = useState<SheetSnap>("full");

  /*
    Wertkarten bleiben aussen vor: sie sind ein vorher aufgeladenes Guthaben
    und im Alltag selten der Vergleichswert.
  */
  const gruppen = useMemo(() => {
    const sichtbar = tickets.filter((ticket) => ticket.kind !== "valuecard");
    return GRUPPEN.map((gruppe) => {
      const eintraege = sichtbar.filter((ticket) => ticket.kind === gruppe.id);
      /*
        Pass-Stufen nach Stufe ordnen (1 oben). Innerhalb einer Stufe die
        guenstigere zuerst — sonst waere die Reihenfolge zufaellig.
      */
      eintraege.sort((a, b) => {
        const sa = stufe(a.name) ?? 0;
        const sb = stufe(b.name) ?? 0;
        if (sa !== sb) return sa - sb;
        return (a.price?.value ?? 0) - (b.price?.value ?? 0);
      });
      return { ...gruppe, eintraege };
    }).filter((gruppe) => gruppe.eintraege.length > 0);
  }, [tickets]);

  const gesamt = gruppen.reduce((n, g) => n + g.eintraege.length, 0);

  const sheet = (
    <DragSheet
      snap={snap}
      onSnapSettled={setSnap}
      onSheetTouch={onSheetTouch}
      /*
        UEBER dem Verbindungsdetail, auch mobil.

        Alle Blaetter liegen auf derselben Ebene (`z-30`), und im DOM steht das
        Detail hinter dem Tarif-Sheet — bei gleichem `z` gewinnt das spaetere,
        also lag das Detail ueber den Preisen (gemeldet 30.10.). Auf dem
        Desktop steht das Tarif-Sheet ohnehin in einer eigenen Spalte; `z-40`
        wirkt dort nicht stoerend.
      */
      /*
        Bewusst schlicht: die Positionierung macht der Aufrufer. Vorher standen
        hier `md:absolute`/`md:fixed` — das Element liegt aber im linken
        Spaltenfluss, dort bezieht sich `absolute` auf diesen Container und das
        Blatt sass bei left 24 statt rechts neben dem Detail.
      */
      /*
        `pointer-events-auto`: das Blatt liegt auf `z-40` und deckt das Detail
        ab — dessen Flaeche darf darunter keine Tipps mehr annehmen. Der
        DragSheet-Rumpf setzt `pointer-events-auto` selbst, hier steht es
        noch einmal, damit es beim naechsten Umbau nicht still verloren geht.
      */
      className="pointer-events-auto z-40 md:!h-auto"
    >
      <Sheet role="dialog" ariaLabel={t("fare.title")} className="max-h-full min-w-0 overflow-x-hidden" onClose={onClose}>
        <SheetHeader className="px-4 pt-3 pb-2.5" {...{ [SHEET_HEAD]: "" }}>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-[var(--ink)]">{t("fare.title")}</h2>
            <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
              {title ?? t("fare.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("results.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </SheetHeader>

        <SheetBody className="px-4 pb-5">
          {gesamt === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">{t("fare.empty")}</p>
          ) : (
            <>
              <p className="mb-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                {t("fare.chooseHint")}
              </p>

              {gruppen.map((gruppe) => (
                <section key={gruppe.id} className="mb-4 last:mb-0">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    {t(gruppe.titel)}
                  </h3>
                  <ul role="radiogroup" aria-label={t(gruppe.titel)} className="overflow-hidden rounded-[var(--radius-field)] border border-[var(--line)]">
                    {gruppe.eintraege.map((ticket, i) => {
                      const nr = stufe(ticket.name);
                      const label = kurz(ticket.name);
                      /* Welcher Eintrag ist gewaehlt? Art UND Stufe muessen passen. */
                      const istWahl =
                        choice.kind === ticket.kind && (choice.stufe ?? null) === nr;
                      return (
                        <li key={ticket.sku || ticket.name}>
                          {/*
                            Die ganze Zeile ist der Knopf. Ein Radio-Punkt links
                            zeigt die Wahl: „jetzt festlegen" statt „merken".
                          */}
                          <button
                            type="button"
                            role="radio"
                            aria-checked={istWahl}
                            onClick={() => onChoice({ kind: ticket.kind as FareChoice["kind"], stufe: nr })}
                            className={cn(
                              "flex w-full items-center gap-2.5 px-3 py-2.5 text-left",
                              i > 0 && "border-t border-[var(--line)]",
                              istWahl ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--canvas)]",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "grid size-4 shrink-0 place-items-center rounded-full border-2",
                                istWahl
                                  ? "border-[var(--brand)]"
                                  : "border-[var(--line)]",
                              )}
                            >
                              {istWahl ? (
                                <span className="size-2 rounded-full bg-[var(--brand)]" />
                              ) : null}
                            </span>
                            <span
                              className={cn(
                                "min-w-0 flex-1 truncate text-sm text-[var(--ink)]",
                                istWahl && "font-semibold",
                              )}
                            >
                              {label}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 text-sm font-bold text-[var(--ink)] tabular",
                                istWahl && "text-[var(--brand)]",
                              )}
                            >
                              {ticket.price ? formatPrice(ticket.price.value, locale) : "–"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}

              <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                {t("fare.note")}
              </p>
            </>
          )}
        </SheetBody>
      </Sheet>
    </DragSheet>
  );

  /*
    Mobil KEINE eigene Maske: das Blatt haengt im selben klickdurchlaessigen
    Layer wie Liste, Detail und Meldungen (`data-map-overlay` am DragSheet).
    Vorher lag hier ein `Overlay` mit `fixed inset-0` — eine zweite, volle
    Klickflaeche ueber der Karte, die sich anders verhielt als die uebrigen
    Blaetter. Alle DragSheets sollen gleich funktionieren: Blatt bedienbar,
    daneben die Karte.
  */
  return sheet;
}
