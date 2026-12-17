import { Suspense } from "react";
import { connection } from "next/server";
import AdminShell from "@/components/AdminShell";
import { prisma } from "@/lib/prisma";
import PrintQrClient from "./PrintQrClient";

export default function PrintQrPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-8 text-slate-600 sm:px-6">
          Menyiapkan daftar kendaraan...
        </main>
      }
    >
      <PrintQrData />
    </Suspense>
  );
}

async function PrintQrData() {
  await connection();
  const trucks = await prisma.tankTruck.findMany({
    select: {
      id: true,
      noPolisi: true,
      namaPt: true,
      jenisMuatan: true,
      kapasitasTangki: true,
      noKim: true,
      qrToken: true,
    },
    orderBy: { noPolisi: "asc" },
  });

  return (
    <AdminShell active="print-qr">
      <PrintQrClient trucks={trucks} />
    </AdminShell>
  );
}
