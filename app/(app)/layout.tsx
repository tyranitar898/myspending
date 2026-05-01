import Link from "next/link";
import { TabsNav } from "@/components/tabs-nav";
import { logout } from "@/app/actions/login";
import { Button } from "@/components/ui/button";
import { UploadProgressProvider } from "./upload-progress";

// Every (app) route reads from Supabase / cookies; never statically prerender.
export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UploadProgressProvider>
      <div className="flex flex-1 flex-col">
        <header className="border-b">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-3">
            <div className="flex items-center gap-6">
              <Link href="/import" className="text-base font-semibold">
                myspending
              </Link>
              <TabsNav />
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/settings/categories"
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Categories
              </Link>
              <form action={logout}>
                <Button type="submit" variant="ghost" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">{children}</main>
      </div>
    </UploadProgressProvider>
  );
}
