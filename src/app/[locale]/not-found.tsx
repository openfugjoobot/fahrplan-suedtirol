"use client";

import Link from "next/link";
import { useLocale, useT } from "@/i18n/provider";

/**
 * 404 innerhalb eines Sprachabschnitts. Sie erbt das Layout, deshalb stehen
 * Sprache und Katalog schon bereit; die Adresse fällt automatisch in die
 * richtige Sprache.
 *
 * Ohne diese Datei lieferte Next seine nackte englische Seite aus, was in einer
 * deutschsprachigen App wie ein Fehler aussieht.
 */
export default function NotFound() {
  const t = useT();
  const locale = useLocale();

  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--canvas)] px-6">
      <div className="w-full max-w-[420px] rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-6 text-center shadow-[var(--shadow-panel)]">
        <p className="font-[family-name:var(--font-display)] text-[34px] font-bold leading-none text-[var(--brand)]">
          404
        </p>
        <h1 className="mt-3 text-[17px] font-semibold text-[var(--ink)]">{t("notFound.title")}</h1>
        <p className="mt-1.5 text-[13px] leading-snug text-[var(--ink-muted)]">{t("notFound.body")}</p>
        <Link
          href={`/${locale}`}
          className="mt-4 inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] bg-[var(--brand)] px-4 text-[14px] font-semibold text-[var(--on-line)] no-underline"
        >
          {t("notFound.action")}
        </Link>
      </div>
    </main>
  );
}
