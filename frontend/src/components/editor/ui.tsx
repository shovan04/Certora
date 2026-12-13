import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

interface IconButtonProps {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
  className?: string;
}

export function IconButton({
  label,
  onClick,
  disabled,
  active,
  children,
  className,
}: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "ed-icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
        active && "is-active",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
  htmlFor,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  htmlFor?: string;
}) {
  return (
    <div>
      <label className="ed-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[11px] leading-4 text-[#8b8f9a]">{hint}</p>}
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix = "pt",
  disabled,
  onFocus,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onFocus?: () => void;
}) {
  return (
    <div>
      <label className="ed-label" htmlFor={`num-${label}`}>
        {label}
      </label>
      <div className="relative">
        <input
          id={`num-${label}`}
          type="number"
          value={Number.isFinite(value) ? Math.round(value) : 0}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onFocus={onFocus}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          className="ed-input ed-number w-full pr-7"
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-[#9a978d]">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

export function Select({
  value,
  onChange,
  children,
  disabled,
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="ed-input ed-select w-full appearance-none pr-8"
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b8f9a]"
      />
    </div>
  );
}

export interface SegmentOption {
  value: string;
  label: ReactNode;
  title?: string;
}

export function Segmented({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: SegmentOption[];
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-lg border border-[#e8e0cf] bg-[#faf6ed] p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex h-8 flex-1 items-center justify-center rounded-[6px] text-[12px] font-medium transition-colors",
            value === option.value
              ? "bg-[#fffefb] text-[#171f33] shadow-[0_1px_2px_rgba(23,31,51,0.08)]"
              : "text-[#6b7080] hover:text-[#171f33]",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8b8f9a]">
      {children}
    </h3>
  );
}
