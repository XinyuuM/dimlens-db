import { requireAdmin } from "@/lib/auth";
import { AdminShell } from "./admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireAdmin(); // middleware 之外的二次校验
  return <AdminShell>{children}</AdminShell>;
}
