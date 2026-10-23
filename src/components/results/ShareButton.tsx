"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import { Icon } from "@/components/ui/Icon";
import { shareText } from "./shareText";
import { shareUrl } from "./shareUrl";

export interface ShareContext {
  from: Stop | null;
  to: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
}

/**
 * Teilbarer Text für einen einzelnen Fahrtabschnitt (Leg).
 */
export function shareLegText(leg: Leg): string {
  const from = leg.departure?.name ?? "–";
  const to = leg.arrival?.name ?? "–";
  const line = leg.line || leg.product;
  const minutes = leg.durationMin;

  const parts = [
    `${from} → ${to}`,
    line ? `${line} · ${minutes} min` : `${minutes} min`,
  ];
  if (leg.modeType === "99" || leg.modeType === "100") {
    parts[0] = `Fußweg: ${from} → ${to}`;
  }
  parts.push("fahrplan·südtirol");
  return parts.join("\n");
}

/**
 * Teilen per Web-Share, mit Clipboard als Rückfallebene und sichtbarer
 * Bestätigung — nie still scheitern. Teilt Text plus Deep-Link derselben Suche.
 */
export function ShareButton({
  connection,
  leg,
  context,
  label = "Teilen",
}: {
  connection?: Connection;
  leg?: Leg;
  context?: ShareContext;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  if (!connection && !leg) return null;

  const share = async () => {
    const text = leg ? shareLegText(leg) : shareText(connection!);
    const url =
      typeof window !== "undefined"
        ? context && connection
          ? shareUrl({ base: window.location.origin + window.location.pathname, ...context, connection })
          : window.location.href
        : "";

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setState("copied");
      window.setTimeout(() => setState("idle"), 2500);
    } catch (error) {
      // Abbruch im Teilen-Dialog ist kein Fehler.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setState("failed");
      window.setTimeout(() => setState("idle"), 2500);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={share}
        aria-label={state === "copied" ? "Link kopiert" : state === "failed" ? "Teilen nicht möglich" : label}
        title={state === "copied" ? "Kopiert" : state === "failed" ? "Nicht möglich" : label}
        className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name={state === "copied" ? "circle-check" : state === "failed" ? "ban" : "share-2"} size={17} />
      </button>
      {/* Status für Screenreader — das Symbol allein sagt nichts. */}
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? "Link kopiert" : state === "failed" ? "Teilen nicht möglich" : ""}
      </span>
    </>
  );
}
