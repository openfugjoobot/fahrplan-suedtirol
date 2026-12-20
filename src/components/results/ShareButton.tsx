"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/provider";
import type { Connection } from "@/domain/connection";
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
 * Teilen per Web-Share, mit Clipboard als Rückfallebene und sichtbarer
 * Bestätigung — nie still scheitern. Teilt Text plus Deep-Link derselben Suche.
 */
export function ShareButton({
  connection,
  context,
  label,
}: {
  connection?: Connection;
  context?: ShareContext;
  label?: string;
}) {
  const t = useT();
  const beschriftung = label ?? t("share.share");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const resetTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  if (!connection) return null;

  const flash = (next: "copied" | "failed") => {
    setState(next);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setState("idle"), 2500);
  };

  const share = async () => {
    const text = shareText(connection);
    const url =
      typeof window !== "undefined"
        ? context
          ? shareUrl({ base: window.location.origin + window.location.pathname, ...context, connection })
          : window.location.href
        : "";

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
      <button
        type="button"
        onClick={share}
        aria-label={state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : beschriftung}
        title={state === "copied" ? t("share.copied") : state === "failed" ? t("share.unavailable") : beschriftung}
        className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name={state === "copied" ? "circle-check" : state === "failed" ? "ban" : "share-2"} size={17} />
      </button>
      {/* Status für Screenreader — das Symbol allein sagt nichts. */}
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? t("share.linkCopied") : state === "failed" ? t("share.failed") : ""}
      </span>
    </>
  );
}
