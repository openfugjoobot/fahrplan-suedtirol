"use client";

import { useState } from "react";
import { useMessages } from "@/hooks/useMessages";

const PRIORITY_LABEL: Record<string, string> = {
  veryHigh: "sehr hoch",
  high: "hoch",
  normal: "normal",
  low: "niedrig",
};

export function MessageList() {
  const { data, error } = useMessages();
  const [openId, setOpenId] = useState<string | null>(null);
  const [onlyImportant, setOnlyImportant] = useState(false);

  if (error) return <p className="p-6 text-sm text-[var(--color-red)]">{(error as Error).message}</p>;
  if (!data) return <p className="p-6 text-sm text-[var(--color-text-muted)]">Lade Verkehrsmeldungen…</p>;

  const visible = onlyImportant
    ? data.filter((message) => message.priority === "high" || message.priority === "veryHigh")
    : data;

  return (
    <div className="mx-auto w-full max-w-[980px] px-4 pb-16 pt-6">
      <h1 className="mb-4 text-[26px] font-bold text-[var(--color-text-strong)]">Aktuelle Meldungen</h1>

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setOnlyImportant(false)}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${onlyImportant ? "border-[var(--color-border)] bg-white" : "border-[var(--color-brand)] bg-[var(--color-brand)] text-white"}`}
        >
          Alle ({data.length})
        </button>
        <button
          type="button"
          onClick={() => setOnlyImportant(true)}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${onlyImportant ? "border-[var(--color-brand)] bg-[var(--color-brand)] text-white" : "border-[var(--color-border)] bg-white"}`}
        >
          Wichtig
        </button>
      </div>

      {visible.length === 0 && <p className="text-sm text-[var(--color-text-muted)]">Keine Meldungen in dieser Auswahl.</p>}

      <div className="flex flex-col gap-2.5">
        {visible.map((message) => {
          const open = openId === message.id;
          return (
            <article key={message.id} className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : message.id)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-[var(--brand-soft)]"
              >
                <span className="flex-1 text-base font-semibold text-[var(--color-text-strong)]">{message.subject}</span>
                {message.priority !== "normal" && message.priority !== "low" && (
                  <span className="rounded-full bg-[var(--delay-soft)] px-2.5 py-0.5 text-xs font-bold uppercase text-[var(--color-red)]">
                    {PRIORITY_LABEL[message.priority] ?? message.priority}
                  </span>
                )}
                <span className="text-sm text-[var(--color-text-muted)]">{open ? "▾" : "▸"}</span>
              </button>

              {(message.title || message.lines.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 px-4 pb-2.5 text-xs text-[var(--color-text-muted)]">
                  {message.title && message.title !== message.subject && <span>{message.title}</span>}
                  {message.lines.slice(0, 5).map((line) => (
                    <span key={line} className="rounded-full bg-[var(--color-surface-alt)] px-2 py-0.5 font-semibold text-[var(--color-text-strong)]">
                      {line}
                    </span>
                  ))}
                </div>
              )}

              {open && (
                <div
                  className="border-t border-[var(--line)] px-4 pb-4 pt-3 text-sm leading-relaxed text-[var(--color-text-strong)] [&_a]:text-[var(--color-brand)] [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-2.5"
                  // provider-authored HTML from EFA (same source the original renders)
                  dangerouslySetInnerHTML={{ __html: message.html }}
                />
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
