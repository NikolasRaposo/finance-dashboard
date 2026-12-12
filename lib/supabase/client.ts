import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { createDemoClient, isDemoMode } from "@/lib/demo/client";

export function createClient() {
  if (isDemoMode) return createDemoClient() as unknown as ReturnType<typeof createBrowserClient<Database>>;
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
