"use client";

import type { Connection } from "@/domain/connection";
import { PunctualityLabel, StatusDot } from "@/components/ui/StatusDot";
import { cn } from "@/lib/cn";

const PRODUCT_BADGE: Record<string, string> = {
  Regionalzug: "R",
  Regionalbus: "B",
  Stadtbus: "B",
  Seilbahn: "S",
};

function badgeFor(connection: Connection): string {
  const first = connection.legs[0];
  if (!first?.line) return "F";
  const product = first.product.toLowerCase();
  if (product.includes("zug") || product.includes("treno")) return "R";
  if (product.includes("seilbahn") || product.includes("funi")) return "S";
  return PRODUCT_BADGE[first.product] ?? "B";
}

interface ConnectionCardProps {
  connection: Connection;
  selected: boolean;
  onSelect: () => void;
}

/** One result, laid out like the app: badge, time range, duration, status. */
export function ConnectionCard({ connection, selected, onSelect }: ConnectionCardProps) {
  const first = connection.legs[0];
  const departure = first?.departure ?? null;
  const platform = departure?.platform;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "grid w-full grid-cols-[24px_1fr_auto] gap-x-2.5 gap-y-1 rounded-[var(--radius-card)] border bg-white px-3.5 py-3 text-left",
        selected
          ? "border-[var(--color-magenta)] shadow-[0_0_0_1px_var(--color-magenta)]"
          : "border-[var(--color-border)] hover:border-[var(--color-brand-light)]",
      )}
    >
      <span className="col-start-1 row-span-3 grid size-6 place-items-center self-start rounded bg-[var(--color-brand-dark)] text-xs font-extrabold text-white">
        {badgeFor(connection)}
      </span>

      <span className="col-start-2 text-base font-bold tabular-nums text-[var(--color-text-strong)]">
        {connection.depart ?? "–"} – {connection.arrive ?? "–"}
      </span>
      <span className="col-start-3 text-[15px] font-bold text-[var(--color-text-strong)]">
        {connection.duration.replace(/^00:/, "")} min
      </span>

      <span className="col-span-2 col-start-2 truncate text-[13.5px] text-[var(--color-text)]">
        <StatusDot punctuality={departure?.punctuality ?? { kind: "unknown" }} />{" "}
        {departure?.realtime ?? departure?.planned ?? "–"}{" "}
        <PunctualityLabel punctuality={departure?.punctuality ?? { kind: "unknown" }} />
        {" · "}ab {departure?.name ?? "–"}
        {platform ? `, Gleis ${platform}` : ""}
      </span>

      {connection.interchange > 0 && (
        <span className="col-span-2 col-start-2 text-xs text-[var(--color-text-muted)]">
          {connection.interchange} Umstieg{connection.interchange === 1 ? "" : "e"}
        </span>
      )}
    </button>
  );
}
