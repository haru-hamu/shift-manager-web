import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

const BRAND = "bg-[#e8621f] active:bg-[#cf5316] text-white";

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "lg";
}) {
  const styles: Record<string, string> = {
    primary: BRAND,
    secondary: "bg-neutral-100 active:bg-neutral-200 text-neutral-800",
    danger: "bg-red-600 active:bg-red-700 text-white",
    ghost: "bg-transparent active:bg-neutral-100 text-neutral-600",
  };
  const sizes: Record<string, string> = {
    md: "min-h-[44px] px-4 text-sm",
    lg: "min-h-[52px] px-5 text-base",
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${styles[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  label,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-sm font-medium text-neutral-700">{label}</span>
      )}
      <input
        className={`h-12 w-full rounded-xl border border-neutral-300 px-3.5 text-base outline-none transition-colors focus:border-[#e8621f] focus:ring-2 focus:ring-[#e8621f]/30 ${className}`}
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-neutral-400">{hint}</span>}
    </label>
  );
}

export function Select({
  label,
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-sm font-medium text-neutral-700">{label}</span>
      )}
      <select
        className={`h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base outline-none focus:border-[#e8621f] focus:ring-2 focus:ring-[#e8621f]/30 ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-neutral-200 bg-white p-4 ${className}`}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  color = "neutral",
}: {
  children: ReactNode;
  color?: "neutral" | "green" | "red" | "orange";
}) {
  const styles: Record<string, string> = {
    neutral: "bg-neutral-100 text-neutral-600",
    green: "bg-green-100 text-green-700",
    red: "bg-red-100 text-red-700",
    orange: "bg-orange-100 text-orange-700",
  };
  return (
    <span className={`inline-block rounded-lg px-2 py-0.5 text-xs font-medium ${styles[color]}`}>
      {children}
    </span>
  );
}

// データが無いときの親切な空状態
export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 px-6 py-10 text-center">
      <div className="mb-3 text-neutral-300">{icon}</div>
      <p className="text-sm font-medium text-neutral-600">{title}</p>
      {hint && <p className="mt-1 text-xs text-neutral-400">{hint}</p>}
    </div>
  );
}
