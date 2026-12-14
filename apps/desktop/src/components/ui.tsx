import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Label({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-bold tracking-[0.15em] text-muted">{children}</p>;
}

export function Button({
  variant = "plain",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "plain" }) {
  const look =
    variant === "primary"
      ? "bg-accent text-white hover:opacity-90"
      : "border border-line bg-white text-ink hover:bg-wash";
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

export function ProgressBar({ value }: { value: number }) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${clamped}%` }} />
    </div>
  );
}
