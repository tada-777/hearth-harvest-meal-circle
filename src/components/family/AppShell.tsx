import { Link } from "@tanstack/react-router";
import { ShoppingCart, UtensilsCrossed, Refrigerator, BookOpen, ScanLine } from "lucide-react";
import { MEMBERS, useMember } from "@/lib/family";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const TABS = [
  { to: "/", label: "Groceries", icon: ShoppingCart },
  { to: "/dinner", label: "Dinner", icon: UtensilsCrossed },
  { to: "/pantry", label: "Pantry", icon: Refrigerator },
  { to: "/recipes", label: "Recipes", icon: BookOpen },
  { to: "/receipt", label: "Receipt", icon: ScanLine },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { member, setMember } = useMember();
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md">
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Who's using the app?</p>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Family member">
          {MEMBERS.map((m) => (
            <button
              key={m}
              onClick={() => setMember(m)}
              aria-pressed={member === m}
              className={cn(
                "h-11 rounded-full text-sm font-semibold transition-colors",
                member === m ? "bg-primary text-primary-foreground shadow-soft" : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </header>
      <main className="flex-1 px-4 pb-28 pt-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground"
              activeProps={{ className: "text-primary" }}
            >
              <Icon className="size-6" />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
