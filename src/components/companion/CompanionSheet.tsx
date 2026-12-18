"use client";

import type { MessageKey } from "@/i18n/messages";
import type { CompanionPhase } from "@/domain/companion";
import { companionText } from "@/lib/companionText";
import { useLocale, useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { LineBadge } from "@/components/ui/LineBadge";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import type { CompanionController } from "@/hooks/useCompanion";

const PHASE_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.phase.before-boarding",
  riding: "companion.phase.riding",
  "waiting-transfer": "companion.phase.waiting-transfer",
  done: "companion.phase.done",
  cancelled: "companion.phase.cancelled",
};

/**
 * Details zum laufenden Begleiter: naechster Schritt, Etappen, Korrektur.
 *
 * Der Dialog liegt ueber der App (`z-40`) und schliesst per Escape, Tipp auf
 * den Hintergrund oder X. Die Korrektur ist bewusst erreichbar: die Ortung
 * kann irren, und der Fahrgast weiss besser, wo er gerade sitzt.
 */
export function CompanionSheet({
  controller,
  onClose,
}: {
  controller: CompanionController;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { plan, state, lastEvent, error } = controller;
  if (!plan || !state) return null;

  const text = lastEvent ? companionText(lastEvent, locale) : null;
  const phaseLabel = t(PHASE_LABEL[state.phase]);
  const showBoarded = state.phase === "before-boarding" || state.phase === "waiting-transfer";
  const showAlighted = state.phase === "riding";

  return (
    <div
      // `data-map-overlay`: Der Dialog liegt in der klickdurchlaessigen
      // Overlay-Ebene der Karte. Ohne die Marke gingen Klicks zum Canvas.
      {...{ "data-map-overlay": "" }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-[var(--scrim)] md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="h-[72dvh] w-full md:h-auto md:max-h-[80dvh] md:max-w-md"
        onClick={(event) => event.stopPropagation()}
      >
        <Sheet
          role="dialog"
          ariaLabel={t("companion.title")}
          onClose={onClose}
          className="rounded-t-[var(--radius-sheet)] md:rounded-[var(--radius-sheet)]"
        >
          <SheetHeader className="px-4 py-3">
            <div className="min-w-0">
              <p className="text-base font-semibold leading-tight text-[var(--ink)]">
                {t("companion.title")}
              </p>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                {phaseLabel} · {plan.origin.name} → {plan.destination.name}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("detail.close")}
              className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
            >
              <Icon name="x" size={18} />
            </button>
          </SheetHeader>

          <SheetBody className="px-4 pb-6 pt-3">
            {text ? (
              <div className="rounded-[var(--radius-field)] bg-[var(--canvas)] px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  {t("companion.next")}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[var(--ink)]">{text.title}</p>
                {text.body ? (
                  <p className="text-sm text-[var(--ink-muted)]">{text.body}</p>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <p className="mt-3 rounded-[var(--radius-field)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--delay)]">
                {t("results.failed")}
              </p>
            ) : null}

            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              {t("companion.legs")}
            </h3>
            <ol className="mt-1.5 space-y-1.5">
              {plan.legs.map((entry) => (
                <li
                  key={entry.index}
                  className={
                    entry.index === state.legIndex
                      ? "rounded-[var(--radius-field)] bg-[var(--brand-soft)] px-2.5 py-2"
                      : "rounded-[var(--radius-field)] px-2.5 py-2"
                  }
                >
                  <div className="flex items-center gap-2">
                    <LineBadge line={entry.line} product={entry.product} mot={entry.mot} compact />
                    <span className="min-w-0 truncate text-sm text-[var(--ink)]">
                      {t("companion.leg", {
                        line: entry.line,
                        from: entry.from.name,
                        to: entry.to.name,
                      })}
                    </span>
                  </div>
                  {entry.from.planned || entry.to.planned ? (
                    <p className="mt-0.5 pl-1 text-xs text-[var(--ink-muted)]">
                      {entry.from.planned ?? "–"} – {entry.to.planned ?? "–"}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>

            <div className="mt-4 flex flex-wrap gap-2">
              {showBoarded ? (
                <button
                  type="button"
                  onClick={() => controller.correct("boarded")}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand)] px-3.5 text-sm font-semibold text-[var(--on-line)]"
                >
                  <Icon name="circle-check" size={16} />
                  {t("companion.boarded")}
                </button>
              ) : null}
              {showAlighted ? (
                <button
                  type="button"
                  onClick={() => controller.correct("alighted")}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand)] px-3.5 text-sm font-semibold text-[var(--on-line)]"
                >
                  <Icon name="circle-check" size={16} />
                  {t("companion.alighted")}
                </button>
              ) : null}
              {showBoarded ? (
                <button
                  type="button"
                  onClick={() => controller.correct("not-boarded")}
                  className="inline-flex min-h-10 items-center rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink)]"
                >
                  {t("companion.notBoarded")}
                </button>
              ) : null}
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[var(--ink-muted)]">
              {t("companion.locationHint")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
              {t("companion.pushHint")}
            </p>

            <button
              type="button"
              onClick={() => {
                controller.stop();
                onClose();
              }}
              className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink-muted)]"
            >
              <Icon name="x" size={16} />
              {t("companion.stop")}
            </button>
          </SheetBody>
        </Sheet>
      </div>
    </div>
  );
}
