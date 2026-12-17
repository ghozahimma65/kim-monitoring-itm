import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  evaluateDocumentExpiry,
  evaluateTruckStatus,
  type TruckStatus,
} from "@/lib/kimChecker";

const statusPresentation: Record<
  TruckStatus,
  { title: string; className: string }
> = {
  VALID: {
    title: "IZIN MASUK VALID — DOKUMEN LENGKAP",
    className: "border-emerald-300 bg-emerald-700 text-white",
  },
  WARNING_H10: {
    title: "PERINGATAN H-10 — WAJIB AJUKAN PERPANJANGAN",
    className: "border-amber-300 bg-amber-400 text-amber-950",
  },
  EXPIRED: {
    title: "DITOLAK / EXPIRED — DOKUMEN MATI",
    className: "border-rose-300 bg-rose-700 text-white",
  },
};

const documentStatusPresentation: Record<
  TruckStatus,
  { label: string; className: string }
> = {
  VALID: {
    label: "BERLAKU",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  WARNING_H10: {
    label: "SEGERA HABIS",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  EXPIRED: {
    label: "EXPIRED",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

function formatIndonesianDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(date);
}

function UnknownTruck() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 text-slate-900">
      <section className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-7 text-center shadow-xl sm:p-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <span aria-hidden="true" className="text-4xl font-bold">
            !
          </span>
        </div>
        <h1 className="mt-5 text-2xl font-extrabold">
          QR Code Tidak Dikenali
        </h1>
        <p className="mt-3 text-slate-600">
          Kendaraan tidak terdaftar pada sistem KIM Integrated Terminal
          Manggis. Hubungi petugas HSSE untuk pemeriksaan.
        </p>
      </section>
    </main>
  );
}

type ScanPageProps = {
  params: Promise<{ token: string }>;
};

export default function ScanPage({ params }: ScanPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-600">
          Memeriksa status dokumen kendaraan...
        </main>
      }
    >
      <ScanResult params={params} />
    </Suspense>
  );
}

async function ScanResult({ params }: ScanPageProps) {
  await connection();
  const { token } = await params;
  const truck = await prisma.tankTruck.findUnique({
    where: { qrToken: token },
  });

  if (!truck) {
    return <UnknownTruck />;
  }

  const checkedAt = new Date();
  const evaluation = evaluateTruckStatus(truck, checkedAt);
  const recentScan = await prisma.scanLog.findFirst({
    where: {
      truckId: truck.id,
      scannedAt: { gte: new Date(checkedAt.getTime() - 60 * 1000) },
    },
    select: { id: true },
  });

  if (!recentScan) {
    await prisma.scanLog.create({
      data: {
        truckId: truck.id,
        statusHasil: evaluation.status,
        detailMasalah:
          evaluation.issues.length > 0 ? evaluation.issues.join("; ") : null,
      },
    });
  }

  const documents = [
    { name: "KIM", date: truck.kimExpiredAt },
    { name: "KEUR (KIR)", date: truck.keurExpiredAt },
    { name: "STNK", date: truck.stnkExpiredAt },
    ...(truck.jenisMuatan === "LPG"
      ? [
          { name: "PSV", date: truck.psvExpiredAt },
          { name: "Bejana Tekan", date: truck.bejanaTekanExpiredAt },
        ]
      : []),
  ];
  const banner = statusPresentation[evaluation.status];
  const timestamp = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Makassar",
  }).format(checkedAt);

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 text-slate-950 sm:px-5 sm:py-7">
      <div className="mx-auto max-w-2xl space-y-4 sm:space-y-5">
        <header
          className={`rounded-2xl border-2 p-5 shadow-md sm:p-7 ${banner.className}`}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-current/20 bg-black/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  evaluation.status === "VALID"
                    ? "bg-emerald-200"
                    : evaluation.status === "WARNING_H10"
                      ? "bg-amber-700"
                      : "bg-rose-200"
                }`}
              />
              {evaluation.status.replaceAll("_", " ")}
            </span>
            <p className="text-xs font-bold uppercase tracking-[0.12em] opacity-90">
              Pemeriksaan KIM · IT Manggis
            </p>
          </div>
          <h1 className="mt-3 text-2xl font-black leading-tight sm:text-3xl">
            {banner.title}
          </h1>
          {evaluation.issues.length > 0 && (
            <div
              className={`mt-4 rounded-xl border p-4 ${
                evaluation.status === "EXPIRED"
                  ? "border-rose-200 bg-rose-950/25"
                  : "border-amber-900/20 bg-white/40"
              }`}
            >
              <p className="text-sm font-bold">Rincian dokumen:</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm font-medium">
                {evaluation.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
        </header>

        {truck.statusProsesKim === "DALAM_PROSES" && (
          <section className="rounded-2xl border-2 border-sky-300 bg-sky-100 p-5 text-sky-950 shadow-sm">
            <h2 className="text-base font-extrabold">
              INFO: PERPANJANGAN KIM SEDANG DALAM PROSES
            </h2>
            {truck.catatanProses && (
              <p className="mt-2 text-sm leading-relaxed">
                {truck.catatanProses}
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-lg font-bold">Identitas Kendaraan</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                No. Polisi
              </dt>
              <dd className="mt-1 text-lg font-extrabold">{truck.noPolisi}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Jenis Muatan
              </dt>
              <dd className="mt-1 font-semibold">{truck.jenisMuatan}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Nama PT
              </dt>
              <dd className="mt-1 font-semibold">{truck.namaPt}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Merk / Tahun
              </dt>
              <dd className="mt-1 font-medium">{truck.merkTahun}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Kapasitas Tangki
              </dt>
              <dd className="mt-1 font-medium">{truck.kapasitasTangki}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                No. KIM
              </dt>
              <dd className="mt-1 font-medium">{truck.noKim}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-lg font-bold">Masa Berlaku Dokumen</h2>
          <div className="mt-4 space-y-3">
            {documents.map((document) => {
              const expiry = document.date
                ? evaluateDocumentExpiry(document.date, checkedAt)
                : null;
              const documentStatus = expiry
                ? documentStatusPresentation[expiry.status]
                : documentStatusPresentation.EXPIRED;
              const daysDescription = expiry
                ? expiry.daysLeft < 0
                  ? `Lewat ${Math.abs(expiry.daysLeft)} hari`
                  : expiry.daysLeft === 0
                    ? "Habis hari ini"
                    : `${expiry.daysLeft} hari lagi`
                : "Belum terdaftar";

              return (
                <article
                  key={document.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div>
                    <h3 className="font-bold">{document.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Expired:{" "}
                      {document.date
                        ? formatIndonesianDate(document.date)
                        : "Belum terdaftar"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {daysDescription}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold ${documentStatus.className}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${
                        !expiry || expiry.status === "EXPIRED"
                          ? "bg-rose-500"
                          : expiry.status === "WARNING_H10"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                    />
                    {documentStatus.label}
                  </span>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="pb-4 text-center text-xs text-slate-500">
          Diperiksa {timestamp} WITA
        </footer>
      </div>
    </main>
  );
}
