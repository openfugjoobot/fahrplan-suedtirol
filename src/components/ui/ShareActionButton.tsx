"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/provider";
import { IconButton, type IconButtonSize, type IconButtonTone } from "./IconButton";

/**
 * Teilen: Web-Share, sonst Zwischenablage — mit sichtbarer Bestätigung, nie
 * still scheitern.
 *
 * Der Ablauf war zweimal geschrieben (`results/ShareButton` für eine
 * Verbindung, `departures/DeparturesShareButton` für die Abfahrten einer
 * Haltestelle) und schon auseinandergelaufen: unterschiedliche Icon-Grössen,
 * unterschiedliche Hover-Töne, und nur einer der beiden hätte eine Korrektur
 * am `AbortError` mitbekommen. Hier steht der Mechanismus einmal; ** was**
 * geteilt wird, bauen die Aufrufer.
 *
 * `payload` ist eine Funktion, kein Paar aus Text und Adresse: der Deep-Link
 * braucht `window.location`, und das gibt es beim Server-Rendern nicht.
 */
export function ShareActionButton({
  payload,
  label,
  size = "lg",
  iconSize,
  tone = "soft",
  className,
}: {
  /** Wird erst beim Tipp ausgewertet (Adresse kommt aus dem Browser). */
  payload: () => { text: string; url: string };
  /** Beschriftung bzw. Name des Knopfes im Ruhezustand. */
  label: string;
  size?: IconButtonSize;
  iconSize?: number;
  tone?: IconButtonTone;
  className?: string;
}) {
  const t = useT();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const resetTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const flash = (next: "copied" | "failed") => {
    setState(next);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setState("idle"), 2500);
  };

  const share = async () => {
    const { text, url } = payload();
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      flash("copied");
    } catch (error) {
      // Abbruch im Teilen-Dialog ist kein Fehler.
      if (error instanceof DOMException && error.name === "AbortError") return;
      flash("failed");
    }
  };

  return (
    <>
      <IconButton
        icon={state === "copied" ? "circle-check" : state === "failed" ? "ban" : "share-2"}
        size={size}
        iconSize={iconSize}
        tone={tone}
        className={className}
        label={
          state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : label
        }
        title={state === "copied" ? t("share.copied") : state === "failed" ? t("share.unavailable") : label}
        onClick={share}
      />
      {/* Status für Screenreader — das Symbol allein sagt nichts. */}
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : ""}
      </span>
    </>
  );
}
