"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

/**
 * Der eine runde Symbol-Knopf: schliessen, zurueck, entfernen, Stern, teilen.
 *
 * Vorher stand `grid size-9 place-items-center rounded-full …` 44-mal im Code,
 * in 18 Dateien und mit leicht verschiedenen Hover-Tönen, Icon-Grössen und
 * Disabled-Zustaenden. Zwei Dinge waren dadurch still falsch: einzelne Knöpfe
 * hatten kein `disabled:opacity-40`, andere waren unter 44 px hoch (WCAG 2.5.8
 * verlangt 24 px, die Marke setzt 44 für die Finger — deshalb `touch`).
 *
 * Der Baustein besitzt nur die **Form** (Raster, Grösse, Radius, Deaktiviert)
 * und ein Farbschema je Zweck. `className` bleibt für Lage (`-mr-1`,
 * `absolute …`) und Übergänge; Farben gehören nicht hinein — `cn` fügt
 * Klassen zusammen, es löst keine Konflikte auf.
 */

/**
 * Höhe/Breite samt passender Icon-Grösse. `touch` und `touchTight` sind die
 * mobilen 44-px-Ziele: am Desktop dürfen sie schrumpfen, in dichten Listen
 * stärker als in einer ruhigen Zeile.
 */
const SIZE = {
  /** In Eingabefeldern (Löschen im Textfeld). */
  xs: { box: "size-6", icon: 14 },
  /** Enge Zeilen (Favoriten-Kugel, Entfernen im Fahrtenbuch). */
  sm: { box: "size-7", icon: 14 },
  /** Dichte Zeilen: Suchvorschlag, Info-Popover. */
  md: { box: "size-8", icon: 16 },
  /** Normalfall in Kopf- und Fusszeilen. */
  lg: { box: "size-9", icon: 17 },
  /** Mobiles 44-px-Ziel, am Desktop 36 px (Trefferzeile, Kopf). */
  touch: { box: "size-11 md:size-9", icon: 17 },
  /** Mobiles 44-px-Ziel, am Desktop 28 px (Streifen mit knapper Höhe). */
  touchTight: { box: "size-11 md:size-7", icon: 14 },
} as const;

const TONE = {
  /** Neutral: schliessen, zurück, entbehrlich. */
  muted: "text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
  /** Aktion neben Text; hebt sich beim Überfahren mit der Markenfarbe. */
  soft: "text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
  /** Feste Markenfarbe: „Fahrtbegleiter", „Standort", Pfeil. */
  brand: "text-[var(--brand)] hover:bg-[var(--brand-soft)]",
  /** Bereits gewählt (Favorit): Markenfarbe, Text bleibt ruhig. */
  strong: "text-[var(--brand-strong)] hover:bg-[var(--brand-soft)]",
  /** Entfernen: warnt beim Überfahren mit der Verspätungsfarbe. */
  danger: "text-[var(--ink-muted)] hover:bg-[var(--canvas)] hover:text-[var(--delay)]",
  /** Kein eigenes Farbschema — der Aufrufer erbt die Farbe der Umgebung. */
  none: "",
} as const;

export type IconButtonSize = keyof typeof SIZE;
export type IconButtonTone = keyof typeof TONE;

export function IconButton({
  icon,
  label,
  size = "lg",
  tone = "muted",
  iconSize,
  title,
  className,
  type = "button",
  ...rest
}: {
  icon: IconName;
  /** Barrierefreier Name. Pflicht: ein Symbol allein sagt nichts. */
  label: string;
  size?: IconButtonSize;
  tone?: IconButtonTone;
  /** Nur wenn das Symbol bewusst grösser/kleiner als die Knopfgrösse sein soll. */
  iconSize?: number;
  /** Tooltip; ohne Angabe derselbe Text wie `label`. */
  title?: string;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "title" | "className">) {
  return (
    <button
      type={type}
      aria-label={label}
      title={title ?? label}
      className={cn(
        "grid shrink-0 place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-40",
        SIZE[size].box,
        TONE[tone],
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={iconSize ?? SIZE[size].icon} />
    </button>
  );
}
