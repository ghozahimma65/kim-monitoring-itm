import Link from "next/link";
import { Suspense } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ScanLine,
  Truck,
  XCircle,
} from "lucide-react";
import { connection } from "next/server";
import AdminShell from "@/components/AdminShell";
import { requireAdmin } from "@/lib/auth";
import { evaluateTruckStatus, type TruckStatus } from "@/lib/kimChecker";
import { prisma } from "@/lib/prisma";

const statusClassNames: Record<TruckStatus, string> = {
  VALID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  WARNING_H10: "border-amber-200 bg-amber-50 text-amber-800",
  EXPIRED: "border-rose-200 bg-rose-50 text-rose-700",
};

const statusLabels: Record<TruckStatus, string> = {
  VALID: "Valid",
  WARNING_H10: "Warning H-10",
  EXPIRED: "Expired",
};

function formatWita(value: Date, includeTime = false) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Makassar",
  }).format(value);
}

function filterUrl(filter: string) {
  return `/trucks?filter=${filter}`;
}

type KpiCardProps = {
  href: string;
  title: string;
  value: number;
  detail: string;
  Icon: typeof Truck;
  accentClassName: string;
};

function KpiCard({
  href,
  title,
  value,
  detail,
  Icon,
  accentClassName,
}: KpiCardProps) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className="mt-3 text-3xl font-extrabold tabular-nums tracking-tight text-slate-950">
            {value}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{detail}</p>
        </div>
        <span className={`rounded-xl p-2.5 ${accentClassName}`}>
          <Icon aria-hidden="true" size={20} />
        </span>
      </div>
      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 transition group-hover:text-slate-950">
        Lihat kendaraan
        <ArrowUpRight aria-hidden="true" size={14} />
      </span>
    </Link>
  );
}

function scanStatusPresentation(status: string) {
  if (status === "VALID") {
    return { label: "Valid", className: statusClassNames.VALID };
  }
  if (status === "WARNING_H10") {
    return { label: "Warning H-10", className: statusClassNames.WARNING_H10 };
  }
  if (status === "EXPIRED") {
    return { label: "Expired", className: statusClassNames.EXPIRED };
  }
  return {
    label: status,
    className: "border-slate-200 bg-slate-50 text-slate-700",
  };
}

function daysLeftLabel(daysLeft: number) {
  if (daysLeft < 0) {
    return `Lewat ${Math.abs(daysLeft)} hari`;
  }
  if (daysLeft === 0) {
    return "Habis hari ini";
  }
  return `H-${daysLeft}`;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
          Memuat dashboard operasional...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();
  await requireAdmin();

  const [trucks, scanLogs] = await Promise.all([
    prisma.tankTruck.findMany({ orderBy: { noPolisi: "asc" } }),
    prisma.scanLog.findMany({
      orderBy: { scannedAt: "desc" },
      take: 10,
      include: {
        truck: {
          select: { noPolisi: true, namaPt: true },
        },
      },
    }),
  ]);

  const evaluatedTrucks = trucks.map((truck) => ({
    truck,
    evaluation: evaluateTruckStatus(truck),
  }));
  const validCount = evaluatedTrucks.filter(
    ({ evaluation }) => evaluation.status === "VALID",
  ).length;
  const warningCount = evaluatedTrucks.filter(
    ({ evaluation }) => evaluation.status === "WARNING_H10",
  ).length;
  const expiredCount = evaluatedTrucks.filter(
    ({ evaluation }) => evaluation.status === "EXPIRED",
  ).length;
  const processingCount = trucks.filter(
    (truck) => truck.statusProsesKim === "DALAM_PROSES",
  ).length;
  const actions = [...evaluatedTrucks]
    .sort(
      (left, right) =>
        left.evaluation.nearestExpiry.daysLeft -
        right.evaluation.nearestExpiry.daysLeft,
    )
    .slice(0, 5);

  return (
    <AdminShell active="dashboard">
      <main className="min-h-[calc(100vh-4.5rem)] bg-slate-50 px-4 py-7 text-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-800">
              Ringkasan operasional
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Dashboard Operasional
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Pantau kelayakan dokumen dan aktivitas gate armada mobil tangki.
            </p>
          </div>
          <Link
            href="/trucks"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            <Truck aria-hidden="true" size={17} />
            Buka manajemen armada
          </Link>
        </section>

        <section
          aria-label="Ringkasan armada"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
        >
          <KpiCard
            href={filterUrl("ALL")}
            title="Total Armada"
            value={trucks.length}
            detail="Seluruh kendaraan terdaftar"
            Icon={Truck}
            accentClassName="bg-slate-100 text-slate-700"
          />
          <KpiCard
            href={filterUrl("VALID")}
            title="Status Valid / Aktif"
            value={validCount}
            detail="Dokumen berlaku lebih dari H-10"
            Icon={CheckCircle2}
            accentClassName="bg-emerald-50 text-emerald-700"
          />
          <KpiCard
            href={filterUrl("WARNING_H10")}
            title="Warning H-10"
            value={warningCount}
            detail="Perlu ajukan perpanjangan"
            Icon={AlertTriangle}
            accentClassName="bg-amber-50 text-amber-700"
          />
          <KpiCard
            href={filterUrl("EXPIRED")}
            title="Expired / Diblokir"
            value={expiredCount}
            detail="Ada dokumen expired atau tidak lengkap"
            Icon={XCircle}
            accentClassName="bg-rose-50 text-rose-700"
          />
          <KpiCard
            href={filterUrl("DALAM_PROSES")}
            title="KIM Dalam Proses"
            value={processingCount}
            detail="Menunggu proses perpanjangan"
            Icon={ClipboardCheck}
            accentClassName="bg-sky-50 text-sky-700"
          />
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-bold text-slate-950">
                  Perlu Tindakan Segera
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Diurutkan berdasarkan dokumen terdekat habis
                </p>
              </div>
              <CalendarClock
                aria-hidden="true"
                className="text-amber-600"
                size={21}
              />
            </div>
            {actions.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                Belum ada kendaraan terdaftar.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {actions.map(({ truck, evaluation }) => (
                  <li key={truck.id}>
                    <Link
                      href={filterUrl(evaluation.status)}
                      className="flex items-start justify-between gap-4 px-5 py-4 transition hover:bg-slate-50 sm:px-6"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-950">
                          {truck.noPolisi}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-slate-600">
                          {truck.namaPt}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {evaluation.nearestExpiry.docName} ·{" "}
                          {formatWita(evaluation.nearestExpiry.date)} ·{" "}
                          {daysLeftLabel(evaluation.nearestExpiry.daysLeft)}
                        </p>
                        {evaluation.issues.length > 0 && (
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {evaluation.issues.join(", ")}
                          </p>
                        )}
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${statusClassNames[evaluation.status]}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 rounded-full ${
                            evaluation.status === "VALID"
                              ? "bg-emerald-500"
                              : evaluation.status === "WARNING_H10"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                          }`}
                        />
                        {statusLabels[evaluation.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-slate-100 px-5 py-3 sm:px-6">
              <Link
                href="/trucks"
                className="text-sm font-semibold text-sky-800 hover:text-sky-950"
              >
                Buka daftar kendaraan
              </Link>
            </div>
          </article>

          <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-bold text-slate-950">
                  Aktivitas Scan Gate Terbaru
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  10 pemeriksaan terakhir
                </p>
              </div>
              <ScanLine
                aria-hidden="true"
                className="text-sky-700"
                size={21}
              />
            </div>
            {scanLogs.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                Belum ada aktivitas scan gate.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {scanLogs.map((log) => {
                  const presentation = scanStatusPresentation(log.statusHasil);
                  return (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-950">
                          {log.truck.noPolisi}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-slate-600">
                          {log.truck.namaPt}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-500">
                          {formatWita(log.scannedAt, true)} WITA
                        </p>
                        {log.detailMasalah && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                            {log.detailMasalah}
                          </p>
                        )}
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${presentation.className}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 rounded-full ${
                            log.statusHasil === "VALID"
                              ? "bg-emerald-500"
                              : log.statusHasil === "WARNING_H10"
                                ? "bg-amber-500"
                                : log.statusHasil === "EXPIRED"
                                  ? "bg-rose-500"
                                  : "bg-slate-400"
                          }`}
                        />
                        {presentation.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </section>

        <footer className="pb-2 text-center text-xs text-slate-500">
          Monitoring KIM · Integrated Terminal Manggis
        </footer>
      </div>
      </main>
    </AdminShell>
  );
}
