"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

interface InputFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  leading?: ReactNode;
  /** Zusatzaktion rechts vor dem X (z. B. GPS-Position übernehmen). */
  trailing?: ReactNode;
  onClear?: () => void;
  invalid?: boolean;
}

/** Pill input matching the shipped `.InputField`: 44 px hoch, Pill-Radius, Fläche aus Tokens. */
export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(function InputField(
  { leading, trailing, onClear, invalid, className, value, ...rest },
  ref,
) {
  return (
    <div
      className={cn(
        // `h-10` statt `h-11`: 40 px reichen und sparen in der Maske Höhe.
        "flex h-10 items-center gap-2 rounded-[24px] border border-[var(--line)] bg-[var(--canvas)] px-3.5",
        // Fokus: Rahmen zieht mit kurzer Bewegung nach, Fläche wird weiß.
        "transition-[border-color,background-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        "focus-within:border-[var(--brand)] focus-within:bg-[var(--surface)] focus-within:shadow-[0_0_0_3px_var(--brand-soft)]",
        invalid && "border-[var(--cancel)] focus-within:border-[var(--cancel)] focus-within:shadow-[0_0_0_3px_var(--delay-soft)]",
        className,
      )}
    >
      {leading}
      <input
        ref={ref}
        value={value}
        aria-invalid={invalid || undefined}
        className="h-full min-w-0 flex-1 appearance-none border-0 bg-transparent text-[15px] text-[var(--ink)] outline-none ring-0 focus:outline-none focus:ring-0 placeholder:text-[var(--ink-muted)]"
        {...rest}
      />
      {trailing}
      {value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Eingabe löschen"
          className="grid size-6 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-black/5"
        >
          <Icon name="x" size={15} />
        </button>
      ) : null}
    </div>
  );
});
