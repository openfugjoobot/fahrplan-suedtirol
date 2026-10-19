import { ICONS, type IconName } from "./icons";

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  /** Decorative icons stay out of the accessibility tree. */
  decorative?: boolean;
}

/**
 * The single way to render an icon. Backed by the SVGs shipped with the
 * original bundle, so no emoji or ad-hoc paths enter the UI.
 */
export function Icon({ name, size = 22, className, decorative = true }: IconProps) {
  return (
    <span
      className={className}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flex: "0 0 auto",
        backgroundImage: `url("${ICONS[name]}")`,
        backgroundSize: "contain",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}
