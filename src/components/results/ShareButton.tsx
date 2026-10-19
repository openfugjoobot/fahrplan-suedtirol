"use client";

import { useState } from "react";
import type { Connection } from "@/domain/connection";
import { shareText } from "./shareText";

/**
 * Teilen per Web-Share, mit Clipboard als Rückfallebene und sichtbarer
 * Bestätigung — nie still scheitern.
 */
export function ShareButton({ connection, label = "Teilen" }: { connection: Connection; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const share = async () => {
    const text = shareText(connection);
    const url = typeof window !== "undefined" ? window.location.href : "";

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setState("copied");
      window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("failed");
      window.setTimeout(() => setState("idle"), 2500);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className="h-9 rounded-[var(--radius-pill)] border border-[var(--line)] px-3 text-[12px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
    >
      {state === "copied" ? "Kopiert" : state === "failed" ? "Nicht möglich" : label}
    </button>
  );
}
