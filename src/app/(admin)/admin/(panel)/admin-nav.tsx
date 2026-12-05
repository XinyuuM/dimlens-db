"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "仪表盘", exact: true },
  { href: "/admin/import", label: "导入批次", exact: false },
  { href: "/admin/pv", label: "PV 候选", exact: false },
];

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1">
      {ITEMS.map(({ href, label, exact }) => {
        const active =
          exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
              active
                ? "bg-sky-50 font-bold text-sky-600"
                : "text-neutral-600 hover:bg-neutral-100"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
