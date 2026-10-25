"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import type { Departure } from "@/domain/departure";
import { Icon } from "@/components/ui/Icon";
import { departuresShareText } from "@/components/results/shareText";
import { departuresShareUrl } from "@/components/results/shareUrl";

export interface ShareableStop {
  id: string;
  name: string;
  place?: string;
  coords?: string;
}

/**
 * Teilen der Abfahrten einer Haltestelle: Web-Share, sonst Zwischenablage —
 * mit sichtbarer Bestätigung, nie still scheitern. Geteilt werden die
 * nächsten Abfahrten als Text plus Deep-Link auf genau diese Haltestelle.
 */
export function DeparturesShareButton({
  stop,
  departures,
  label,
}: {
  stop: ShareableStop;
  departures: Departure[];
  label?: string;
}) {
  const t = useT();
  const beschriftung = label ?? t("departures.share");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const share = async () => {
    const text = departuresShareText({ stopName: stop.name, place: stop.place, departures });
    const url = departuresShareUrl({
      base: window.location.origin + window.location.pathname,
      stop,
    });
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
        aria-label={state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : beschriftung}
        title={state === "copied" ? t("share.copied") : state === "failed" ? t("share.unavailable") : beschriftung}
        className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
      >
        <Icon name={state === "copied" ? "circle-check" : state === "failed" ? "ban" : "share-2"} size={16} />
      </button>
      {/* Status für Screenreader — das Symbol allein sagt nichts. */}
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : ""}
      </span>
    </>
  );
}
