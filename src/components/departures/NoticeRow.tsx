"use client";

import { useState } from "react";
import type { Notice } from "@/domain/notice";
import { Icon } from "@/components/ui/Icon";

/**
 * Meldungen, die an einer Fahrt haengen (Sperre, Ersatzverkehr, Umleitung).
 *
 * Ruhig: nur ein Zeichen mit der Anzahl. Erst der Tipp klappt den Text auf —
 * dort sucht man ihn, wenn einen etwas stoert, und die Liste bleibt lesbar.
 * Der HTML-Text kommt von EFA und wird wie in der Meldungsliste ausgegeben.
 */
export function NoticeRow({ notices }: { notices: Notice[] }) {
  return (
    <li className="border-t border-[var(--line)] px-4 py-1.5">
      <NoticeList notices={notices} />
    </li>
  );
}

/**
 * Derselbe Block ohne Listen-Kontext — fuer den Kopf der Detailansicht, wo
 * kein `li` hingehoert.
 */
export function NoticeList({ notices }: { notices: Notice[] }) {
  const [offen, setOffen] = useState(false);
  if (!notices.length) return null;
  const mehrere = notices.length > 1;

  return (
    <div className="py-1.5">
      <button
        type="button"
        aria-expanded={offen}
        onClick={() => setOffen((wert) => !wert)}
        className="flex w-full items-center gap-1.5 text-left text-[12px] text-[var(--delay)] hover:underline"
      >
        <Icon name="triangle-alert" size={13} />
        {mehrere ? `${notices.length} Hinweise` : "Hinweis"}
        <Icon name={offen ? "chevron-up" : "chevron-down"} size={13} className="ml-auto" />
      </button>
      {offen && (
        <div className="mt-1.5 space-y-2 pb-1">
          {notices.map((notice) => (
            <div key={`${notice.title}-${notice.html.slice(0, 24)}`}>
              {mehrere || notice.subtitle ? (
                <p className="text-[12px] font-semibold text-[var(--ink)]">{notice.title}</p>
              ) : null}
              {/* Fremd-HTML von EFA — gleiche Behandlung wie in der Meldungsliste. */}
              <div
                className="text-[12px] leading-relaxed text-[var(--ink-muted)] [&_a]:text-[var(--brand)] [&_li]:ml-4 [&_li]:list-disc [&_p]:mb-1"
                dangerouslySetInnerHTML={{ __html: notice.html }}
              />
              {notice.url ? (
                <a
                  href={notice.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--brand)]"
                >
                  Mehr dazu
                  <Icon name="external-link" size={11} />
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
