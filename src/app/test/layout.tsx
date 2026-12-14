import { requireAdminPage } from "@/lib/adminAccess";

export default async function TestLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage("/test");
  return children;
}
