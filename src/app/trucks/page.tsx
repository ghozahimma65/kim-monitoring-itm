import { Suspense } from "react";
import AdminShell from "@/components/AdminShell";
import TrucksClient, { type TruckFilter } from "./TrucksClient";

type TrucksPageProps = {
  searchParams: Promise<{ filter?: string | string[] }>;
};

function parseTruckFilter(value: string | string[] | undefined): TruckFilter {
  if (
    value === "VALID" ||
    value === "WARNING_H10" ||
    value === "EXPIRED" ||
    value === "DALAM_PROSES"
  ) {
    return value;
  }
  return "ALL";
}

export default function TrucksPage({ searchParams }: TrucksPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8 text-slate-600">
          Menyiapkan daftar kendaraan...
        </main>
      }
    >
      <TrucksPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TrucksPageContent({ searchParams }: TrucksPageProps) {
  const { filter } = await searchParams;
  return (
    <AdminShell active="trucks">
      <TrucksClient initialFilter={parseTruckFilter(filter)} />
    </AdminShell>
  );
}
