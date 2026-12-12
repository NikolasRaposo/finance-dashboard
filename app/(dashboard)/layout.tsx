import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MobileNav, SideNav } from "@/components/side-nav";
import { isDemoMode } from "@/lib/demo/client";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen w-full">
      <SideNav userEmail={user.email ?? ""} />
      <div className="flex-1 flex flex-col min-w-0">
        <MobileNav />
        {isDemoMode && (
          <p className="border-b bg-muted px-4 py-2 text-center text-xs text-muted-foreground md:px-8">
            Demo mode: fixed sample data, no sign-in, and changes are disabled.
          </p>
        )}
        <main className="flex-1 p-4 md:p-8">
          <div className="max-w-7xl mx-auto w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
