"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { Icon } from "./Icon";

interface InputFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  leading?: ReactNode;
  /**
   * Zusatzaktion am rechten Rand, hinter dem Löschen-X (z. B. GPS-Position
   * übernehmen). Reihenfolge: erst das X, dann diese Aktion — die Suchmaske
   * hat X und Ortung am 13.12. getauscht.
   */
  trailing?: ReactNode;
  onClear?: () => void;
  invalid?: boolean;
  /**
   * Randlos für die Suchmaske: Der Rahmen kommt dort von der Schiene, das Feld
   * ist reiner Text. Fokus zeigt sich als Fläche plus duenner Ring, damit der
   * Indikator ohne Rahmen sichtbar bleibt.
   */
  bare?: boolean;
}

/** Pill input matching the shipped `.InputField`: 44 px hoch, Pill-Radius, Fläche aus Tokens. */
export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(function InputField(
  { leading, trailing, onClear, invalid, bare = false, className, value, ...rest },
  ref,
) {
  const t = useT();
  return (
    <div
      className={cn(
        "flex h-11 items-center gap-2",
        bare
          ? cn(
              /*
                KEINE negativen Raender: `-mx-2` machte das Feld 16 px breiter
                als seine Spalte — in der Maske ragte es ueber die Schiene und
                den Tausch-Knopf, in der Schnellwahl bis an den Kartenrand
                (gemeldet 17.12.). Das Feld bleibt jetzt in seiner Spalte:
                `w-full` plus `min-w-0`, damit lange Namen nicht schieben.
              */
              "w-full min-w-0 rounded-[10px] border-0 bg-transparent px-2",
              "transition-[background-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              /*
                Fokus als duenner Ring um das ganze Feld statt als Unterstrich:
                der 2-px-Strich unten wirkte wie eine Umrandung, die aus dem
                Feld herausragt (gemeldet 17.12.). Der Ring bleibt ein
                sichtbarer Indikator (WCAG 2.4.11).
              */
              "focus-within:bg-[var(--canvas)] focus-within:shadow-[inset_0_0_0_1px_var(--brand)]",
              invalid && "shadow-[inset_0_0_0_1px_var(--cancel)]",
            )
          : cn(
              "rounded-[24px] border border-[var(--line)] bg-[var(--canvas)] px-4",
              // Fokus: Rahmen zieht mit kurzer Bewegung nach, Fläche wird weiß.
              "transition-[border-color,background-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              /*
                Zwei Pixel Markenfarbe als Fokusring (1 px Rahmen + 1 px Schatten):
                ein 1-px-Rahmen allein ist fuer WCAG 2.4.11 zu duenn, und der frueher
                hier stehende 3-px-Kranz in `--brand-soft` erreichte gegen Weiss keine
                3:1 — er war sichtbar, aber kein belastbarer Indikator (gemessen
                07.12.). `--brand` gegen `--surface` sind 4,78:1.
              */
              "focus-within:border-[var(--brand)] focus-within:bg-[var(--surface)] focus-within:shadow-[0_0_0_1px_var(--brand)]",
              invalid && "border-[var(--cancel)] focus-within:border-[var(--cancel)] focus-within:shadow-[0_0_0_1px_var(--cancel)]",
            ),
        className,
      )}
    >
      {leading}
      <input
        ref={ref}
        value={value}
        aria-invalid={invalid || undefined}
        className={cn(
          "h-full min-w-0 flex-1 appearance-none border-0 bg-transparent text-base text-[var(--ink)] outline-none ring-0 focus:outline-none focus:ring-0 placeholder:text-[var(--ink-muted)]",
          bare && "font-semibold",
        )}
        {...rest}
      />
      {value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={t("search.clearInput")}
          className="grid size-6 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-black/5"
        >
          <Icon name="x" size={15} />
        </button>
      ) : null}
      {trailing}
    </div>
  );
});
