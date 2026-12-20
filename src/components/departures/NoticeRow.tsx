"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import type { Notice } from "@/domain/notice";
import { Icon } from "@/components/ui/Icon";
import { Disclosure } from "@/components/ui/Disclosure";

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
  const t = useT();
  const [offen, setOffen] = useState(false);
  if (!notices.length) return null;
  const mehrere = notices.length > 1;

  return (
    <div className="py-1.5">
      <button
        type="button"
        aria-expanded={offen}
        /* Der breite Streifen ist zugleich Ziehflaeche fuer das Sheet: ein Tipp
           klappt die Meldung auf, Ziehen bewegt das Blatt (siehe DragSheet). */
        data-sheet-drag=""
        onClick={() => setOffen((wert) => !wert)}
        /* Mindestens 24 px hoch: die Zeile ist ein Schalter (WCAG 2.5.8). */
        className="flex min-h-6 w-full items-center gap-1.5 py-1 text-left text-xs text-[var(--delay)] hover:underline"
      >
        {/* Die Zeile heißt „Meldung“ — dafür ein Zeichen, nicht je Meldung ein anderes. */}
        <Icon name="triangle-alert" size={13} />
        {mehrere ? t("notice.many", { count: notices.length }) : t("notice.one")}
        {/* Ein Pfeil, der dreht — vorher wurden zwei Symbole getauscht. */}
        <Icon name="chevron-down" size={16} className="fp-chevron ml-auto" data-open={offen ? "true" : "false"} />
      </button>
      {/* Zugeklappt nimmt `Disclosure` den Text aus dem Accessibility-Tree. */}
      <Disclosure open={offen}>
        <div>
          <div className="mt-1.5 space-y-2 pb-1">
            {notices.map((notice) => (
              <div key={`${notice.title}-${notice.html.slice(0, 24)}`}>
                {mehrere || notice.subtitle ? (
                  <p className="text-xs font-semibold text-[var(--ink)]">{notice.title}</p>
                ) : null}
                {/* Fremd-HTML von EFA — gleiche Behandlung wie in der Meldungsliste. */}
                <div
                  className="text-xs leading-relaxed text-[var(--ink-muted)] [&_a]:text-[var(--brand)] [&_li]:ml-4 [&_li]:list-disc [&_p]:mb-1"
                  dangerouslySetInnerHTML={{ __html: notice.html }}
                />
              </div>
            ))}
          </div>
        </div>
      </Disclosure>
    </div>
  );
}
