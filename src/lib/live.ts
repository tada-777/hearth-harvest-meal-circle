import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type TableName = keyof Tables;
export type Row<T extends TableName> = Tables[T]["Row"];

/** Reads a whole family table and keeps it live via local storage events. */
export function useLiveTable<T extends TableName>(table: T, orderBy = "created_at", ascending = true) {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel(`${table}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, () => {
        qc.invalidateQueries({ queryKey: [table] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [table, qc]);
  return useQuery({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select("*").order(orderBy, { ascending }).limit(10000);
      if (error) throw error;
      return data as unknown as Row<T>[];
    },
  });
}
