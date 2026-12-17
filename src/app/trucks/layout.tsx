import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth";

type TrucksLayoutProps = {
  children: ReactNode;
};

export default function TrucksLayout({ children }: TrucksLayoutProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Memeriksa akses admin...
        </main>
      }
    >
      <ProtectedTrucks>{children}</ProtectedTrucks>
    </Suspense>
  );
}

async function ProtectedTrucks({ children }: TrucksLayoutProps) {
  await connection();
  await requireAdmin();
  return children;
}
