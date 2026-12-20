"use client";
import { useT } from "@/i18n/provider";

/** Ein Zustand, ein Muster: Laden, leer, Fehler — nie ein nackter Text. */
export function StatePanel({
  kind,
  title,
  description,
  details,
  action,
}: {
  kind: "loading" | "empty" | "error";
  title: string;
  description: string;
  details?: string;
  action?: { label: string; onClick: () => void };
}) {
  const t = useT();
  const tone =
    kind === "error"
      ? "var(--cancel)"
      : kind === "empty"
        ? "var(--ink-muted)"
        : "var(--brand)";

  return (
    <div
      /*
        Fehler sind `alert` (assertive): „Fahrplan nicht erreichbar" ist eine
        Störung, kein Statuswechsel. Leer/Laden bleiben `status` (polite).
      */
      role={kind === "error" ? "alert" : "status"}
      aria-live={kind === "error" ? "assertive" : "polite"}
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <span
        aria-hidden="true"
        className="size-10 rounded-full"
        style={{ background: kind === "error" ? "var(--delay-soft)" : "var(--brand-soft)" }}
      />
      <p className="text-base font-semibold" style={{ color: tone }}>
        {title}
      </p>
      <p className="max-w-[34ch] text-sm text-[var(--ink-muted)]">{description}</p>

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-2 h-10 rounded-[var(--radius-field)] bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--on-line)]"
        >
          {action.label}
        </button>
      )}

      {details && (
        <details className="mt-2 w-full max-w-[38ch] text-left text-xs text-[var(--ink-muted)]">
          <summary className="cursor-pointer">{t("state.technical")}</summary>
          <code className="mt-1 block break-words">{details}</code>
        </details>
      )}
    </div>
  );
}
