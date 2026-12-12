// In-memory stand-in for the Supabase client, used when NEXT_PUBLIC_DEMO_MODE=1.
// It answers the same query-builder calls and RPCs the app uses, from lib/demo/data.ts.
// Writes are refused with a friendly error, so every server instance shows the same data.
import { buildDemoData, DEMO_USER, type DemoData } from "./data";
import type { CashflowDay, KpisMonth, TransactionView } from "@/types/database";

export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

const READ_ONLY = { message: "Demo mode: changes are disabled. This copy runs on fixed sample data." };

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null };

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

function transactionsView(db: DemoData, today: string): TransactionView[] {
  const in30 = iso(addDays(new Date(), 30));
  return db.transactions.map((t) => {
    const c = db.categories.find((x) => x.id === t.category_id);
    const a = db.accounts.find((x) => x.id === t.account_id);
    const status: TransactionView["status"] = t.payment_date
      ? "paid"
      : t.due_date < today
        ? "overdue"
        : t.due_date > in30
          ? "scheduled"
          : "pending";
    return {
      ...t,
      status,
      category_name: c?.name ?? null,
      category_color: c?.color ?? null,
      account_name: a?.name ?? null,
      account_color: a?.color ?? null,
    };
  });
}

class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private sorts: { col: string; asc: boolean }[] = [];
  private max: number | null = null;
  private one = false;
  private write = false;

  constructor(private rows: () => Row[]) {}

  select(_cols?: string) {
    return this;
  }
  insert(_v: unknown) {
    this.write = true;
    return this;
  }
  update(_v: unknown) {
    this.write = true;
    return this;
  }
  upsert(_v: unknown) {
    this.write = true;
    return this;
  }
  delete() {
    this.write = true;
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  neq(col: string, v: unknown) {
    this.filters.push((r) => r[col] !== v);
    return this;
  }
  is(col: string, v: unknown) {
    this.filters.push((r) => (r[col] ?? null) === v);
    return this;
  }
  gt(col: string, v: string | number) {
    this.filters.push((r) => (r[col] as string | number) > v);
    return this;
  }
  gte(col: string, v: string | number) {
    this.filters.push((r) => (r[col] as string | number) >= v);
    return this;
  }
  lt(col: string, v: string | number) {
    this.filters.push((r) => (r[col] as string | number) < v);
    return this;
  }
  lte(col: string, v: string | number) {
    this.filters.push((r) => (r[col] as string | number) <= v);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[col]));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.sorts.push({ col, asc: opts?.ascending ?? true });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }

  private run(): Result {
    if (this.write) return { data: null, error: READ_ONLY };
    let out = this.rows().filter((r) => this.filters.every((f) => f(r)));
    if (this.sorts.length) {
      out = [...out].sort((a, b) => {
        for (const { col, asc } of this.sorts) {
          const x = a[col] as string | number | boolean | null;
          const y = b[col] as string | number | boolean | null;
          if (x === y) continue;
          if (x === null) return 1;
          if (y === null) return -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    if (this.max !== null) out = out.slice(0, this.max);
    if (this.one) return out[0] ? { data: out[0], error: null } : { data: null, error: { message: "Not found." } };
    return { data: out, error: null };
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

function kpisFor(db: DemoData, start: Date): KpisMonth {
  const from = iso(start);
  const to = iso(new Date(start.getFullYear(), start.getMonth() + 1, 0));
  const k = { month: from, income_paid: 0, expense_paid: 0, income_pending: 0, expense_pending: 0, balance: 0 };
  for (const t of db.transactions) {
    if (t.due_date < from || t.due_date > to) continue;
    const paid = t.payment_date !== null;
    if (t.type === "income") {
      if (paid) k.income_paid += t.amount;
      else k.income_pending += t.amount;
    } else if (paid) k.expense_paid += t.amount;
    else k.expense_pending += t.amount;
  }
  k.balance = k.income_paid - k.expense_paid;
  return k;
}

function paidDelta(db: DemoData, accountId?: string): number {
  return db.transactions
    .filter((t) => t.payment_date !== null && (!accountId || t.account_id === accountId))
    .reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
}

export function createDemoClient() {
  const db = buildDemoData();
  const today = iso(new Date());

  const tables: Record<string, () => Row[]> = {
    categories: () => db.categories as unknown as Row[],
    accounts: () => db.accounts as unknown as Row[],
    transactions: () => db.transactions as unknown as Row[],
    recurrences: () => db.recurrences as unknown as Row[],
    v_transactions: () => transactionsView(db, today) as unknown as Row[],
    profiles: () => [{ id: DEMO_USER.id, email: DEMO_USER.email, name: "Demo", role: "viewer" }],
  };

  const rpcs: Record<string, (args: Record<string, unknown>) => unknown> = {
    fn_total_balance: () =>
      db.accounts.filter((a) => a.active).reduce((s, a) => s + a.initial_balance, 0) + paidDelta(db),
    fn_account_balance: ({ p_account }) => {
      const a = db.accounts.find((x) => x.id === p_account);
      return (a?.initial_balance ?? 0) + paidDelta(db, p_account as string);
    },
    fn_kpis_series: ({ p_months }) => {
      const n = Math.max(Number(p_months ?? 12), 1);
      const now = new Date();
      return Array.from({ length: n }, (_, i) => kpisFor(db, new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1)));
    },
    fn_kpis_month: () => {
      const now = new Date();
      return [kpisFor(db, new Date(now.getFullYear(), now.getMonth(), 1))];
    },
    fn_cashflow_projection: ({ p_days }) => {
      const days: CashflowDay[] = [];
      const n = Number(p_days ?? 90);
      for (let i = 0; i <= n; i++) {
        const day = iso(addDays(new Date(), i));
        const ts = db.transactions.filter((t) => t.due_date === day);
        const inflow = ts.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
        const outflow = ts.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
        days.push({ day, inflow, outflow, day_balance: inflow - outflow });
      }
      return days;
    },
  };

  const user = { id: DEMO_USER.id, email: DEMO_USER.email };
  const ok = <T,>(data: T) => Promise.resolve({ data, error: null });

  return {
    from: (table: string) => new Query(tables[table] ?? (() => [])),
    rpc: (name: string, args: Record<string, unknown> = {}) =>
      Promise.resolve(
        rpcs[name] ? { data: rpcs[name](args), error: null } : { data: null, error: { message: `Unknown RPC ${name}` } },
      ),
    auth: {
      getUser: () => ok({ user }),
      getSession: () => ok({ session: { user } }),
      signOut: () => Promise.resolve({ error: null }),
      signInWithOAuth: () => ok({ provider: null, url: "/" }),
      exchangeCodeForSession: () => ok({ session: null, user }),
      mfa: {
        getAuthenticatorAssuranceLevel: () => ok({ currentLevel: "aal2", nextLevel: "aal2", currentAuthenticationMethods: [] }),
        listFactors: () => ok({ all: [], totp: [], phone: [] }),
        enroll: () => Promise.resolve({ data: null, error: READ_ONLY }),
        challenge: () => Promise.resolve({ data: null, error: READ_ONLY }),
        verify: () => Promise.resolve({ data: null, error: READ_ONLY }),
        unenroll: () => Promise.resolve({ data: null, error: READ_ONLY }),
      },
    },
  };
}
