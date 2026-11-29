import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export const MEMBERS = ["Tada", "Kera", "Levon", "Rae"] as const;
export type Member = (typeof MEMBERS)[number];

// Windsor Heights Hy-Vee walking route order.
export const AISLES = ["Produce", "Deli", "Bakery", "Pantry", "Household", "Dairy", "Meats", "Frozen"] as const;
export const STORAGE = ["Pantry", "Fridge", "Freezer"] as const;
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const KEY = "family-member";
const Ctx = createContext<{ member: Member; setMember: (m: Member) => void }>({ member: "Tada", setMember: () => {} });

export function FamilyProvider({ children }: { children: ReactNode }) {
  const [member, setState] = useState<Member>("Tada");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved && (MEMBERS as readonly string[]).includes(saved)) setState(saved as Member);
  }, []);
  const setMember = (m: Member) => {
    setState(m);
    localStorage.setItem(KEY, m);
  };
  return <Ctx.Provider value={{ member, setMember }}>{children}</Ctx.Provider>;
}

export const useMember = () => useContext(Ctx);

export function weekStart(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return toISODate(x);
}
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function daysUntil(iso: string, today = new Date()) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((new Date(y ?? 0, (m ?? 1) - 1, d ?? 1).getTime() - t.getTime()) / 86400000);
}
