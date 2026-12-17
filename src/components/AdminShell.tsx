import Link from "next/link";
import {
  LayoutDashboard,
  QrCode,
  ScanLine,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { ReactNode } from "react";
import LogoutButton from "@/components/LogoutButton";

type AdminShellProps = {
  active: "dashboard" | "trucks" | "print-qr";
  children: ReactNode;
};

const navigation = [
  { id: "dashboard", label: "Dashboard", href: "/", Icon: LayoutDashboard },
  { id: "trucks", label: "Armada", href: "/trucks", Icon: Truck },
  { id: "print-qr", label: "Cetak QR", href: "/trucks/print-qr", Icon: QrCode },
  { id: "scanner", label: "Scanner", href: "/scanner", Icon: ScanLine },
] as const;

export default function AdminShell({ active, children }: AdminShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="admin-shell-header sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 shadow-xs backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <ShieldCheck aria-hidden="true" size={23} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold tracking-[0.08em] text-slate-950">
                KIM IT MANGGIS
              </span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">
                Integrated Terminal Manggis
              </span>
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="order-3 flex w-full flex-wrap items-center gap-1 md:order-2 md:w-auto"
          >
            {navigation.map(({ id, label, href, Icon }) => {
              const isActive = id === active;
              return (
                <Link
                  key={id}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    isActive
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  }`}
                >
                  <Icon aria-hidden="true" size={17} />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="order-2 flex shrink-0 items-center gap-2 md:order-3">
            <span
              aria-label="Admin HSSE"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 sm:px-3"
            >
              <span className="size-2 rounded-full bg-emerald-500" />
              <span className="sm:hidden">HSSE</span>
              <span className="hidden sm:inline">Admin HSSE</span>
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
