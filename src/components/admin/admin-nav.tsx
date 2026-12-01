"use client";

import { Boxes, LayoutDashboard, Settings, SlidersHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const tabs = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/providers", label: "Providers", icon: Boxes },
  { href: "/admin/models", label: "Models", icon: SlidersHorizontal },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="border-border bg-background/95 border-b">
      <nav className="mx-auto flex max-w-6xl scrollbar-thin gap-1 overflow-x-auto px-4">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              className={cn(
                "flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm transition-colors",
                active
                  ? "border-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
              href={tab.href}
              key={tab.href}
            >
              <tab.icon className="size-4" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
