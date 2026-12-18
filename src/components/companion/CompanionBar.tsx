"use client";

import type { MessageKey } from "@/i18n/messages";
import type { CompanionPhase } from "@/domain/companion";
import { companionText } from "@/lib/companionText";
import { useLocale, useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { LineBadge } from "@/components/ui/LineBadge";
import type { CompanionController } from "@/hooks/useCompanion";

const PHASE_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.phase.before-boarding",
  riding: "companion.phase.riding",
  "waiting-transfer": "companion.phase.waiting-transfer",
  done: "companion.phase.done",
  cancelled: "companion.phase.cancelled",
};

/**
 * Schmale Leiste unter der Kopfzeile: der naechste Schritt der begleiteten
 * Fahrt, ein Tipp oeffnet die Details. Sie liegt ausserhalb der Karte, damit
 * sie in jeder Ansicht sichtbar bleibt und keine Bedienung verdeckt.
 */
export function CompanionBar({
  controller,
  onOpen,
}: {
  controller: CompanionController;
  onOpen: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { plan, state, leg, lastEvent } = controller;
  if (!plan || !state) return null;

  const text = lastEvent ? companionText(lastEvent, locale) : null;
  const title = text?.title ?? t(PHASE_LABEL[state.phase]);
  const body =
    text?.body ??
    (leg ? t("companion.leg", { line: leg.line, from: leg.from.name, to: leg.to.name }) : "");

  return (
    <div
      data-testid="companion-bar"
      // `data-map-overlay`: die Leiste sitzt in der Overlay-Ebene der Karte und
      // muss Klicks annehmen (sonst faellt der Tipp durch zum Karten-Canvas).
      {...{ "data-map-overlay": "" }}
      className="relative z-20 flex items-center gap-1 border-b border-[var(--line)] bg-[var(--brand-soft)] py-1.5 pl-3 pr-1.5"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${t("companion.open")}: ${title}`}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        {leg ? (
          <LineBadge
            line={leg.line}
            product={leg.product}
            mot={leg.mot}
            compact
          />
        ) : null}
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-[var(--ink)]">{title}</span>
          <span className="block truncate text-[11px] leading-tight text-[var(--ink-muted)]">{body}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={controller.stop}
        aria-label={t("companion.stop")}
        className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface)]"
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
