/**
 * The single way to render an icon. Backed by Lucide (ISC), imported through
 * scripts/import-lucide.mjs — inline SVG, so `currentColor` and `size` work.
 */
import type { CSSProperties } from "react";
import { LUCIDE_ICONS, type LucideName } from "./lucide";

export type IconName = LucideName;

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
  /** Decorative icons stay out of the accessibility tree. */
  decorative?: boolean;
}

export function Icon({ name, size = 20, className, style, decorative = true }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      /*
        Groesse in rem statt px: die eingestellte Schriftgroesse
        (`data-text-size`) skaliert so auch die Symbole. Die Attribute bleiben
        als px-Fallback; das Inline-Style gewinnt.
      */
      style={{ display: "inline-block", width: `${size / 16}rem`, height: `${size / 16}rem`, flex: "0 0 auto", ...style }}
      dangerouslySetInnerHTML={{ __html: LUCIDE_ICONS[name] }}
    />
  );
}
