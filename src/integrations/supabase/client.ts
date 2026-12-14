import staticRecipes from "@/data/recipes.json";

type AnyRow = Record<string, any>;

const STORAGE_PREFIX = "hearth_harvest_v1_";
const listeners = new Map<string, Set<() => void>>();

function notify(table: string) {
  window.dispatchEvent(new CustomEvent("hh-table-change", { detail: table }));
  listeners.get(table)?.forEach((fn) => fn());
}

function readTable(table: string): AnyRow[] {
  if (typeof window === "undefined") {
    return table === "recipes" ? (staticRecipes as AnyRow[]) : [];
  }
  const raw = localStorage.getItem(STORAGE_PREFIX + table);
  const localRows: AnyRow[] = raw ? JSON.parse(raw) : [];

  if (table === "recipes") {
    const overridesRaw = localStorage.getItem(STORAGE_PREFIX + "recipe_overrides");
    const overrides: Record<string, AnyRow> = overridesRaw ? JSON.parse(overridesRaw) : {};
    const mergedStatic = (staticRecipes as AnyRow[]).map((r) => ({
      ...r,
      ...(overrides[r.id] || {}),
    }));
    const staticIds = new Set(mergedStatic.map((r) => r.id));
    const customRecipes = localRows.filter((r) => !staticIds.has(r.id));
    return [...mergedStatic, ...customRecipes];
  }

  return localRows;
}

function writeTable(table: string, rows: AnyRow[]) {
  if (typeof window === "undefined") return;
  if (table === "recipes") {
    const staticIds = new Set((staticRecipes as AnyRow[]).map((r) => r.id));
    const customOnly = rows.filter((r) => !staticIds.has(r.id));
    localStorage.setItem(STORAGE_PREFIX + table, JSON.stringify(customOnly));
  } else {
    localStorage.setItem(STORAGE_PREFIX + table, JSON.stringify(rows));
  }
  notify(table);
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

class LocalQueryBuilder {
  private table: string;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: any = null;
  private filters: ((row: AnyRow) => boolean)[] = [];
  private orderField: string | null = null;
  private orderAsc = true;
  private maxRows: number | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(_cols = "*") {
    this.op = "select";
    return this;
  }

  insert(rows: AnyRow | AnyRow[]) {
    this.op = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch: AnyRow) {
    this.op = "update";
    this.payload = patch;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  in(col: string, vals: any[]) {
    const set = new Set(vals);
    this.filters.push((r) => set.has(r[col]));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderField = col;
    this.orderAsc = opts?.ascending ?? true;
    return this;
  }

  limit(n: number) {
    this.maxRows = n;
    return this;
  }

  private async execute() {
    let rows = readTable(this.table);

    if (this.op === "insert") {
      const now = new Date().toISOString();
      const inserted = (this.payload as AnyRow[]).map((item) => ({
        id: item.id || makeId(),
        created_at: item.created_at || now,
        is_purchased: false,
        is_favorite: false,
        rating: 0,
        ...item,
      }));
      writeTable(this.table, [...rows, ...inserted]);
      return { data: inserted, error: null };
    }

    if (this.op === "update") {
      const matches = (r: AnyRow) => this.filters.every((fn) => fn(r));
      if (this.table === "recipes" && typeof window !== "undefined") {
        const overridesRaw = localStorage.getItem(STORAGE_PREFIX + "recipe_overrides");
        const overrides: Record<string, AnyRow> = overridesRaw ? JSON.parse(overridesRaw) : {};
        for (const r of rows) {
          if (matches(r)) {
            overrides[r.id] = { ...(overrides[r.id] || {}), ...this.payload };
          }
        }
        localStorage.setItem(STORAGE_PREFIX + "recipe_overrides", JSON.stringify(overrides));
      }
      const updated = rows.map((r) => (matches(r) ? { ...r, ...this.payload } : r));
      writeTable(this.table, updated);
      return { data: updated.filter(matches), error: null };
    }

    if (this.op === "delete") {
      const matches = (r: AnyRow) => this.filters.every((fn) => fn(r));
      const remaining = rows.filter((r) => !matches(r));
      writeTable(this.table, remaining);
      return { data: null, error: null };
    }

    let result = rows.filter((r) => this.filters.every((fn) => fn(r)));
    if (this.orderField) {
      const f = this.orderField;
      const dir = this.orderAsc ? 1 : -1;
      result = [...result].sort((a, b) => String(a[f] ?? "").localeCompare(String(b[f] ?? "")) * dir);
    }
    if (this.maxRows !== null) {
      result = result.slice(0, this.maxRows);
    }
    return { data: result, error: null };
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export const supabase = {
  from(table: string) {
    return new LocalQueryBuilder(table);
  },
  storage: {
    from(_bucket: string) {
      return {
        list: async () => ({ data: [], error: null }),
        upload: async () => ({ data: { path: "" }, error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
      };
    },
  },
  channel(name: string) {
    const table = name.split("-")[0] ?? "";
    let cb: (() => void) | null = null;
    return {
      on(_event: string, _filter: any, handler: () => void) {
        cb = handler;
        if (!listeners.has(table)) listeners.set(table, new Set());
        listeners.get(table)!.add(handler);
        return this;
      },
      subscribe() {
        return { table, cb };
      },
    };
  },
  removeChannel(sub: any) {
    if (sub?.table && sub?.cb) {
      listeners.get(sub.table)?.delete(sub.cb);
    }
  },
};
