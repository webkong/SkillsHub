import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { TerminalWindow } from "@/components/terminal/terminal-window";
import { ScrapeClient } from "./scrape-client";

export const dynamic = "force-dynamic";

export default async function ScrapePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/login");

  const role = (session.user as { role?: string }).role ?? "USER";
  if (role !== "ADMIN") {
    return (
      <TerminalWindow title="scrape">
        <p className="text-destructive">$ error: 需要 ADMIN 角色才能访问爬取管理</p>
        <p className="text-muted-foreground mt-2">当前角色无权限，请联系管理员。</p>
      </TerminalWindow>
    );
  }

  return <ScrapeClient />;
}
