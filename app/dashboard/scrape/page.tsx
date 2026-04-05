import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ScrapeClient } from "./scrape-client";

export const dynamic = "force-dynamic";

export default async function ScrapePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/login");
  if ((session.user as { role?: string }).role !== "ADMIN") redirect("/dashboard");

  return <ScrapeClient />;
}
