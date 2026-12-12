// Fixed sample data for demo mode (NEXT_PUBLIC_DEMO_MODE=1). Dates are relative to
// today, so the dashboard always shows a current month, recent history and upcoming bills.
import type { Account, Category, Recurrence, Transaction } from "@/types/database";

export const DEMO_USER = { id: "00000000-0000-4000-8000-000000000001", email: "demo@finance-dashboard.app" };

const STAMP = "2026-01-01T00:00:00.000Z";
const uuid = (prefix: number, n: number) =>
  `00000000-0000-4000-8${String(prefix).padStart(3, "0")}-${String(n).padStart(12, "0")}`;

function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Day `day` of the month `offset` months away from `ref`, clamped to the month length. */
function monthDay(ref: Date, offset: number, day: number): Date {
  const last = new Date(ref.getFullYear(), ref.getMonth() + offset + 1, 0).getDate();
  return new Date(ref.getFullYear(), ref.getMonth() + offset, Math.min(day, last));
}

const CATEGORY_ROWS: [string, Category["type"], string, string][] = [
  ["Salary", "income", "#16a34a", "Wallet"],
  ["Freelance", "income", "#0ea5e9", "Laptop"],
  ["Investments", "income", "#84cc16", "TrendingUp"],
  ["Other Income", "income", "#10b981", "Plus"],
  ["Housing", "expense", "#dc2626", "Home"],
  ["Groceries", "expense", "#b91c1c", "ShoppingCart"],
  ["Utilities", "expense", "#6366f1", "Plug"],
  ["Transport", "expense", "#22c55e", "Car"],
  ["Dining", "expense", "#ec4899", "Utensils"],
  ["Health", "expense", "#a855f7", "HeartPulse"],
  ["Subscriptions", "expense", "#f97316", "CreditCard"],
  ["Taxes", "expense", "#ef4444", "FileText"],
  ["Other Expense", "expense", "#71717a", "MoreHorizontal"],
];

const ACCOUNT_ROWS: [string, string | null, Account["type"], number, string, string | null][] = [
  ["Checking", "Demo Bank", "checking", 5000, "#2563eb", "4821"],
  ["Savings", "Demo Bank", "savings", 12000, "#16a34a", "9034"],
  ["Credit Card", "Demo Bank", "credit_card", 0, "#dc2626", "7712"],
  ["Cash", null, "cash", 300, "#64748b", null],
];

export type DemoData = {
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  recurrences: Recurrence[];
};

export function buildDemoData(today = new Date()): DemoData {
  const categories: Category[] = CATEGORY_ROWS.map(([name, type, color, icon], i) => ({
    id: uuid(1, i + 1),
    name,
    type,
    color,
    icon,
    parent_id: null,
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const cat = (name: string) => categories.find((c) => c.name === name)!.id;

  const accounts: Account[] = ACCOUNT_ROWS.map(([name, bank, type, initial, color, digits], i) => ({
    id: uuid(2, i + 1),
    name,
    bank,
    type,
    initial_balance: initial,
    currency: "USD",
    active: true,
    color,
    last_digits: digits,
    notes: null,
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const acc = (name: string) => accounts.find((a) => a.name === name)!.id;

  // Deterministic pseudo-random amounts, so every server instance shows the same numbers.
  let seed = 20261211;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const vary = (base: number, spread: number) => Math.round((base + (rand() - 0.5) * 2 * spread) * 100) / 100;

  const todayIso = iso(today);
  const transactions: Transaction[] = [];
  const add = (
    description: string,
    type: Transaction["type"],
    amount: number,
    category: string,
    account: string,
    due: Date,
    method: string,
    opts: { forcePending?: boolean; recurrence?: string } = {},
  ) => {
    const dueIso = iso(due);
    const paid = !opts.forcePending && dueIso <= todayIso;
    transactions.push({
      id: uuid(3, transactions.length + 1),
      description,
      type,
      amount,
      category_id: cat(category),
      account_id: acc(account),
      accrual_date: dueIso,
      due_date: dueIso,
      payment_date: paid ? dueIso : null,
      payment_method: method,
      notes: null,
      attachment_url: null,
      recurrence_id: opts.recurrence ?? null,
      installment_current: null,
      installment_total: null,
      tags: null,
      created_by: DEMO_USER.id,
      created_at: STAMP,
      updated_at: STAMP,
    });
  };

  // Eleven months of history, the current month and two months ahead.
  for (let m = -11; m <= 2; m++) {
    add("Monthly salary", "income", 4200, "Salary", "Checking", monthDay(today, m, 5), "bank_transfer", { recurrence: uuid(4, 1) });
    if (m % 2 === 0 || m === -7) add("Website project", "income", vary(1400, 350), "Freelance", "Checking", monthDay(today, m, 18), "bank_transfer");
    if (m % 3 === 0) add("Dividends", "income", vary(120, 30), "Investments", "Savings", monthDay(today, m, 22), "bank_transfer");

    add("Rent", "expense", 1300, "Housing", "Checking", monthDay(today, m, 1), "bank_transfer", { recurrence: uuid(4, 2) });
    add("Internet", "expense", 59.9, "Utilities", "Checking", monthDay(today, m, 10), "bank_transfer", { recurrence: uuid(4, 3) });
    add("Gym", "expense", 39, "Health", "Credit Card", monthDay(today, m, 12), "credit_card", { recurrence: uuid(4, 4) });
    add("Streaming", "expense", 15.99, "Subscriptions", "Credit Card", monthDay(today, m, 14), "credit_card", { recurrence: uuid(4, 5) });
    if (m % 3 === 0) add("Quarterly taxes", "expense", 420, "Taxes", "Checking", monthDay(today, m, 20), "bank_transfer", { recurrence: uuid(4, 6) });
    if (m > 0) continue; // future months only carry the recurring bills

    add("Electricity bill", "expense", vary(95, 25), "Utilities", "Checking", monthDay(today, m, 8), "bank_transfer");
    add("Supermarket", "expense", vary(240, 60), "Groceries", "Credit Card", monthDay(today, m, 6), "credit_card");
    add("Supermarket", "expense", vary(180, 50), "Groceries", "Credit Card", monthDay(today, m, 21), "credit_card");
    add("Fuel", "expense", vary(60, 15), "Transport", "Credit Card", monthDay(today, m, 9), "credit_card");
    add("Fuel", "expense", vary(55, 15), "Transport", "Credit Card", monthDay(today, m, 24), "credit_card");
    add("Restaurant", "expense", vary(48, 20), "Dining", "Credit Card", monthDay(today, m, 16), "credit_card");
    if (m % 4 === 0) add("Pharmacy", "expense", vary(35, 10), "Health", "Cash", monthDay(today, m, 26), "cash");
  }

  // One bill left unpaid two days ago, to show the "overdue" status.
  const overdue = new Date(today);
  overdue.setDate(overdue.getDate() - 2);
  add("Phone bill", "expense", 29.9, "Utilities", "Checking", overdue, "bank_transfer", { forcePending: true });

  const recurrences: Recurrence[] = [
    ["Monthly salary", "income", 4200, "Salary", "Checking", "monthly", 5],
    ["Rent", "expense", 1300, "Housing", "Checking", "monthly", 1],
    ["Internet", "expense", 59.9, "Utilities", "Checking", "monthly", 10],
    ["Gym", "expense", 39, "Health", "Credit Card", "monthly", 12],
    ["Streaming", "expense", 15.99, "Subscriptions", "Credit Card", "monthly", 14],
    ["Quarterly taxes", "expense", 420, "Taxes", "Checking", "quarterly", 20],
  ].map(([description, type, amount, category, account, frequency, day], i) => ({
    id: uuid(4, i + 1),
    description: description as string,
    type: type as Recurrence["type"],
    amount: amount as number,
    category_id: cat(category as string),
    account_id: acc(account as string),
    frequency: frequency as Recurrence["frequency"],
    due_day: day as number,
    start_date: iso(monthDay(today, -11, day as number)),
    end_date: null,
    active: true,
    // Transactions are generated up to two months ahead, so the next run is the third.
    next_run: iso(monthDay(today, 3, day as number)),
    created_at: STAMP,
    updated_at: STAMP,
  }));

  return { categories, accounts, transactions, recurrences };
}
