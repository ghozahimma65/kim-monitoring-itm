"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";

const subscribeToLocation = () => () => {};
const getBrowserOrigin = () => window.location.origin;
const getServerOrigin = () => "";

export type PrintTruck = {
  id: string;
  noPolisi: string;
  namaPt: string;
  jenisMuatan: string;
  kapasitasTangki: string;
  noKim: string;
  qrToken: string;
};

type PrintQrClientProps = {
  trucks: PrintTruck[];
};

export default function PrintQrClient({ trucks }: PrintQrClientProps) {
  const [selectedIds, setSelectedIds] = useState(
    () => new Set(trucks.map((truck) => truck.id)),
  );
  const browserOrigin = useSyncExternalStore(
    subscribeToLocation,
    getBrowserOrigin,
    getServerOrigin,
  );
  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/+$/, "") || browserOrigin;

  function toggleTruck(truckId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(truckId)) {
        next.delete(truckId);
      } else {
        next.add(truckId);
      }
      return next;
    });
  }

  const selectedTrucks = trucks.filter((truck) => selectedIds.has(truck.id));

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 text-slate-900 sm:px-6 lg:px-8">
      <header className="print-toolbar mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-800">
            Operasional / QR
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950">
            Cetak Batch QR
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {selectedTrucks.length} dari {trucks.length} stiker dipilih.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/trucks"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            Kembali
          </Link>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set(trucks.map((truck) => truck.id)))}
            className="min-h-10 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Pilih Semua
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            className="min-h-10 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Kosongkan
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={selectedTrucks.length === 0}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer aria-hidden="true" size={17} />
            Cetak Sekarang
          </button>
        </div>
      </header>

      {trucks.length === 0 ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-slate-600 shadow-xs">
          Belum ada data mobil tangki untuk dicetak.
        </p>
      ) : selectedTrucks.length === 0 ? (
        <p className="print-toolbar rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Pilih setidaknya satu mobil tangki untuk mencetak stiker QR.
        </p>
      ) : (
        <section className="print-qr-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {selectedTrucks.map((truck) => (
            <article
              key={truck.id}
              className="qr-sticker relative flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white p-5 text-center shadow-xs"
            >
              <label className="print-toolbar absolute right-3 top-3 flex items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={selectedIds.has(truck.id)}
                  onChange={() => toggleTruck(truck.id)}
                  aria-label={`Pilih ${truck.noPolisi} untuk dicetak`}
                  className="size-4 accent-emerald-700"
                />
                Pilih
              </label>
              <p className="mt-3 text-[10px] font-bold tracking-wide text-slate-700">
                KIM IT MANGGIS — PERTAMINA PATRA NIAGA
              </p>
              <div className="my-2 flex size-36 items-center justify-center">
                {baseUrl ? (
                  <QRCodeCanvas
                    value={`${baseUrl}/scan/${encodeURIComponent(truck.qrToken)}`}
                    size={256}
                    level="M"
                    includeMargin
                    className="size-36"
                  />
                ) : (
                  <span className="text-xs text-slate-500">Menyiapkan QR...</span>
                )}
              </div>
              <h2 className="text-xl font-extrabold tracking-wide text-slate-950">
                {truck.noPolisi}
              </h2>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {truck.namaPt}
              </p>
              <p className="mt-1 text-xs text-slate-700">
                {truck.jenisMuatan} · {truck.kapasitasTangki}
              </p>
              <p className="mt-1 text-xs text-slate-600">No. KIM: {truck.noKim}</p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
