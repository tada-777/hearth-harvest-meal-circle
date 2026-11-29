import { cn } from "@/lib/utils";
import type { InputHTMLAttributes, SelectHTMLAttributes, ButtonHTMLAttributes } from "react";

export const Field = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} className={cn("h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-hidden focus:ring-2 focus:ring-ring", className)} />
);
export const Pick = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cn("h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-hidden focus:ring-2 focus:ring-ring", className)} />
);
export const Btn = ({ className, variant = "primary", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "ghost" }) => (
  <button
    {...p}
    className={cn(
      "inline-flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50",
      variant === "primary" && "bg-primary text-primary-foreground shadow-soft hover:bg-primary/90",
      variant === "soft" && "bg-secondary text-secondary-foreground hover:bg-secondary/80",
      variant === "ghost" && "text-muted-foreground hover:bg-muted",
      className,
    )}
  />
);
export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div {...p} className={cn("rounded-2xl border border-border bg-card p-4 shadow-soft", className)} />
);
export const SectionHead = ({ children, count }: { children: React.ReactNode; count?: number }) => (
  <h2 className="mb-2 mt-5 flex items-center gap-2 text-lg font-semibold">
    {children}
    {count !== undefined && <span className="rounded-full bg-muted px-2 text-xs font-sans text-muted-foreground">{count}</span>}
  </h2>
);
