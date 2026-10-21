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
        "flex h-11 items-center gap-2 rounded-[24px] border border-[var(--color-surface-alt)] bg-[var(--color-surface-alt)] px-4",
        "transition-colors focus-within:border-[var(--color-brand)] focus-within:bg-[var(--color-surface)]",
        invalid && "border-[var(--color-red)]",
        className,
      )}
    >
      {leading}
      <input
        ref={ref}
        value={value}
        aria-invalid={invalid || undefined}
        className="h-full min-w-0 flex-1 appearance-none border-0 bg-transparent text-[15px] text-[var(--color-text-strong)] outline-none ring-0 focus:outline-none focus:ring-0 placeholder:text-[var(--color-text)]"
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
