"use client";

import { cn } from "@/lib/cn";
import type { SanitizedHtml } from "@/domain/sanitizedHtml";

/**
 * HTML aus EFA — Meldungstext, Anhang, Hinweis zur Fahrt.
 * Das Markup kommt vom EFA-Server, ist aber **bereits bereinigt**: die Mapper
 * schicken es durch `sanitizeEfaHtml` (`efa/mappers/notices.ts`,
 * `efa/mappers/addInfo.ts`). Das ist kein Kommentar mehr, sondern der Typ:
 * `Notice.html` und `TrafficMessage.html` sind `SanitizedHtml`, und den Typ
 * erzeugt nur `sanitizeEfaHtml`. Deshalb ist `dangerouslySetInnerHTML` hier
 * vertretbar — aber nur über diesen Baustein: die Listen- und Link-Regeln
 * standen vorher dreimal im Code (`MessageList`, `NoticeRow`,
 * `CompanionView`) und liefen auseinander.
 * Was `sanitizeEfaHtml` durchlässt (p, br, Listen, Links, Zeilenumbrüche) muss
 * hier auch gestaltet sein, sonst sieht eine Aufzählung wie Fließtext aus.
 */

/** Zwei Größen: Meldungsliste (`sm`) und die schmalen Hinweiszeilen (`xs`). */
export type EfaRichTextSize = "sm" | "xs";
export type EfaRichTextTone = "ink" | "muted";

const SIZE: Record<EfaRichTextSize, string> = {
  sm: "text-sm",
  xs: "text-xs",
};

const TONE: Record<EfaRichTextTone, string> = {
  ink: "text-[var(--ink)]",
  muted: "text-[var(--ink-muted)]",
};

/**
 * Listen-Einzug und Absatzabstand hängen an der Schriftgröße: in der
 * Meldungsliste ist mehr Platz, in der Hinweiszeile weniger. Beide Aufrufer
 * hatten diese Paare schon so — hier stehen sie einmal.
 */
const BLOCK: Record<EfaRichTextSize, string> = {
  sm: "[&_li]:ml-5 [&_p]:mb-2",
  xs: "[&_li]:ml-4 [&_p]:mb-1",
};

/**
 * Kürzung: `line-clamp-N` muss als vollständiger Klassenname dastehen, sonst
 * erzeugt Tailwind die Regel nicht (kein dynamisches Zusammensetzen).
 */
const CLAMP = { 2: "line-clamp-2", 3: "line-clamp-3" } as const;

export function EfaRichText({
  html,
  size = "xs",
  tone = "muted",
  clamp,
  clamped = false,
  className,
}: {
  /** Bereinigtes EFA-HTML (`sanitizeEfaHtml`), nie roher Wire-Text. */
  html: SanitizedHtml;
  size?: EfaRichTextSize;
  tone?: EfaRichTextTone;
  /** Höchstens so viele Zeilen; ohne Angabe steht der ganze Text. */
  clamp?: 2 | 3;
  /** Aufgeklappt? Nur mit `clamp` wirksam. */
  clamped?: boolean;
  className?: string;
}) {
  const gekuerzt = clamp !== undefined && !clamped;
  return (
    <div
      className={cn(
        "leading-relaxed [&_a]:text-[var(--brand)] [&_li]:list-disc",
        SIZE[size],
        TONE[tone],
        BLOCK[size],
        gekuerzt && clamp !== undefined && CLAMP[clamp],
        className,
      )}
      /*
        `line-clamp` schneidet nur visuell — der volle Text bliebe im
        Accessibility-Tree, und „Mehr anzeigen" bewirkte für Screenreader
        nichts. `inert`/`aria-hidden` machen das Zuklappen echt.
      */
      inert={gekuerzt || undefined}
      aria-hidden={gekuerzt || undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
