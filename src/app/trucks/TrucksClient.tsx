"use client";

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { QRCodeCanvas } from "qrcode.react";
import * as XLSX from "xlsx";
import { useRouter } from "next/navigation";
import type { TankTruck } from "@/generated/prisma/client";
import {
  evaluateTruckStatus,
  type TruckStatus,
} from "@/lib/kimChecker";
import { downloadQrStickerPng } from "@/lib/downloadQrSticker";
import {
  parseTruckImportRow,
  TRUCK_IMPORT_COLUMNS,
  type TruckInputResult,
} from "@/lib/truckValidation";

type DateFields =
  | "kimExpiredAt"
  | "keurExpiredAt"
  | "stnkExpiredAt"
  | "psvExpiredAt"
  | "bejanaTekanExpiredAt"
  | "createdAt"
  | "updatedAt";

type TruckRecord = Omit<TankTruck, DateFields> & {
  kimExpiredAt: string;
  keurExpiredAt: string;
  stnkExpiredAt: string;
  psvExpiredAt: string | null;
  bejanaTekanExpiredAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type TruckForm = {
  noPolisi: string;
  merkTahun: string;
  jenisMuatan: "BBM" | "LPG";
  kapasitasTangki: string;
  namaPt: string;
  noKim: string;
  kimExpiredAt: string;
  keurExpiredAt: string;
  stnkExpiredAt: string;
  noPsv: string;
  psvExpiredAt: string;
  noBejanaTekan: string;
  bejanaTekanExpiredAt: string;
  statusProsesKim: "AKTIF" | "DALAM_PROSES" | "DITOLAK";
  catatanProses: string;
};

type ImportPreviewRow = {
  rowNumber: number;
  source: Record<string, unknown>;
  result: TruckInputResult;
};

type ImportSummary = {
  inserted: number;
  updated: number;
  failed: number;
  errors: Array<{
    row: number;
    noPolisi?: string;
    error: string;
  }>;
};

export type TruckFilter = "ALL" | TruckStatus | "DALAM_PROSES";
type CargoFilter = "ALL" | "BBM" | "LPG";

type TrucksClientProps = {
  initialFilter: TruckFilter;
};

function isTruckFilter(value: string): value is TruckFilter {
  return (
    value === "ALL" ||
    value === "VALID" ||
    value === "WARNING_H10" ||
    value === "EXPIRED" ||
    value === "DALAM_PROSES"
  );
}

type KimRenewalForm = {
  noKim: string;
  kimExpiredAt: string;
  keurExpiredAt: string;
  stnkExpiredAt: string;
  psvExpiredAt: string;
  bejanaTekanExpiredAt: string;
};

const inputClassName =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-600 focus:ring-4 focus:ring-sky-100";
const labelClassName = "block text-sm font-medium text-slate-700";
const toolbarActionClassName =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 disabled:cursor-wait disabled:opacity-50";

function emptyForm(): TruckForm {
  return {
    noPolisi: "",
    merkTahun: "",
    jenisMuatan: "BBM",
    kapasitasTangki: "",
    namaPt: "",
    noKim: "",
    kimExpiredAt: "",
    keurExpiredAt: "",
    stnkExpiredAt: "",
    noPsv: "",
    psvExpiredAt: "",
    noBejanaTekan: "",
    bejanaTekanExpiredAt: "",
    statusProsesKim: "AKTIF",
    catatanProses: "",
  };
}

function dateInputValue(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

function formFromTruck(truck: TruckRecord): TruckForm {
  return {
    noPolisi: truck.noPolisi,
    merkTahun: truck.merkTahun,
    jenisMuatan: truck.jenisMuatan === "LPG" ? "LPG" : "BBM",
    kapasitasTangki: truck.kapasitasTangki,
    namaPt: truck.namaPt,
    noKim: truck.noKim,
    kimExpiredAt: dateInputValue(truck.kimExpiredAt),
    keurExpiredAt: dateInputValue(truck.keurExpiredAt),
    stnkExpiredAt: dateInputValue(truck.stnkExpiredAt),
    noPsv: truck.noPsv ?? "",
    psvExpiredAt: dateInputValue(truck.psvExpiredAt),
    noBejanaTekan: truck.noBejanaTekan ?? "",
    bejanaTekanExpiredAt: dateInputValue(truck.bejanaTekanExpiredAt),
    statusProsesKim:
      truck.statusProsesKim === "DALAM_PROSES" ||
      truck.statusProsesKim === "DITOLAK"
        ? truck.statusProsesKim
        : "AKTIF",
    catatanProses: truck.catatanProses ?? "",
  };
}

function kimRenewalFormFromTruck(truck: TruckRecord): KimRenewalForm {
  return {
    noKim: truck.noKim,
    kimExpiredAt: dateInputValue(truck.kimExpiredAt),
    keurExpiredAt: dateInputValue(truck.keurExpiredAt),
    stnkExpiredAt: dateInputValue(truck.stnkExpiredAt),
    psvExpiredAt: dateInputValue(truck.psvExpiredAt),
    bejanaTekanExpiredAt: dateInputValue(truck.bejanaTekanExpiredAt),
  };
}

function statusPresentation(status: TruckStatus) {
  if (status === "EXPIRED") {
    return {
      label: "Expired",
      className: "border-rose-200 bg-rose-50 text-rose-700",
      Icon: XCircle,
    };
  }
  if (status === "WARNING_H10") {
    return {
      label: "Warning H-10",
      className: "border-amber-200 bg-amber-50 text-amber-800",
      Icon: AlertTriangle,
    };
  }
  return {
    label: "Valid",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    Icon: CheckCircle2,
  };
}

function formatWitaDate(value: Date | string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(new Date(value));
}

function daysLeftLabel(daysLeft: number) {
  if (daysLeft < 0) {
    return `lewat ${Math.abs(daysLeft)} hari`;
  }
  if (daysLeft === 0) {
    return "hari ini";
  }
  return `${daysLeft} hari lagi`;
}

function readApiError(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

async function requestTruckList() {
  const response = await fetch("/api/trucks", { cache: "no-store" });
  const body: unknown = await response.json();
  if (!response.ok) {
    throw new Error(readApiError(body, "Gagal mengambil daftar mobil tangki."));
  }
  if (!Array.isArray(body)) {
    throw new Error("Respons daftar mobil tangki tidak valid.");
  }

  return body as TruckRecord[];
}

function importDisplayValue(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  return String(value);
}

function getScanUrl(truck: TruckRecord) {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  const baseUrl =
    configuredBaseUrl ||
    (typeof window !== "undefined" ? window.location.origin : "");
  return `${baseUrl}/scan/${encodeURIComponent(truck.qrToken)}`;
}

export default function TrucksClient({ initialFilter }: TrucksClientProps) {
  const router = useRouter();
  const [trucks, setTrucks] = useState<TruckRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TruckFilter>(initialFilter);
  const [cargoFilter, setCargoFilter] = useState<CargoFilter>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTruck, setEditingTruck] = useState<TruckRecord | null>(null);
  const [form, setForm] = useState<TruckForm>(emptyForm);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importFileError, setImportFileError] = useState<string | null>(null);
  const [importRows, setImportRows] = useState<ImportPreviewRow[]>([]);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [qrTruck, setQrTruck] = useState<TruckRecord | null>(null);
  const [qrErrorMessage, setQrErrorMessage] = useState<string | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const [kimActionTruck, setKimActionTruck] = useState<TruckRecord | null>(null);
  const [kimActionTab, setKimActionTab] = useState<"processing" | "renew">(
    "processing",
  );
  const [processNote, setProcessNote] = useState("");
  const [renewalForm, setRenewalForm] = useState<KimRenewalForm>({
    noKim: "",
    kimExpiredAt: "",
    keurExpiredAt: "",
    stnkExpiredAt: "",
    psvExpiredAt: "",
    bejanaTekanExpiredAt: "",
  });
  const [kimActionBusy, setKimActionBusy] = useState(false);
  const [kimActionError, setKimActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    requestTruckList()
      .then((data) => {
        if (!cancelled) {
          setTrucks(data);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Gagal mengambil daftar mobil tangki.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTrucks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return trucks.filter((truck) => {
      const matchesStatus =
        statusFilter === "ALL"
          ? true
          : statusFilter === "DALAM_PROSES"
            ? truck.statusProsesKim === "DALAM_PROSES"
            : evaluateTruckStatus(truck).status === statusFilter;
      const matchesSearch =
        !query ||
        [truck.noPolisi, truck.namaPt, truck.noKim].some((value) =>
          value.toLocaleLowerCase("id-ID").includes(query),
        );
      const matchesCargo =
        cargoFilter === "ALL" || truck.jenisMuatan === cargoFilter;
      return matchesStatus && matchesSearch && matchesCargo;
    });
  }, [cargoFilter, search, statusFilter, trucks]);

  function openCreateModal() {
    setEditingTruck(null);
    setForm(emptyForm());
    setErrorMessage(null);
    setModalOpen(true);
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setCargoFilter("ALL");
    router.replace("/trucks", { scroll: false });
  }

  function openEditModal(truck: TruckRecord) {
    setEditingTruck(truck);
    setForm(formFromTruck(truck));
    setErrorMessage(null);
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) {
      return;
    }
    setModalOpen(false);
    setEditingTruck(null);
    setErrorMessage(null);
  }

  function openImportModal() {
    setImportFileName("");
    setImportFileError(null);
    setImportRows([]);
    setImportSummary(null);
    setImportModalOpen(true);
  }

  function openQrModal(truck: TruckRecord) {
    setQrTruck(truck);
    setQrErrorMessage(null);
  }

  function openKimActionModal(truck: TruckRecord) {
    setKimActionTruck(truck);
    setKimActionTab("processing");
    setProcessNote(truck.catatanProses ?? "");
    setRenewalForm(kimRenewalFormFromTruck(truck));
    setKimActionError(null);
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function closeKimActionModal() {
    if (kimActionBusy) {
      return;
    }
    setKimActionTruck(null);
    setKimActionError(null);
  }

  async function submitKimAction(
    event: FormEvent<HTMLFormElement>,
    mode: "MARK_PROCESSING" | "RENEW_KIM",
  ) {
    event.preventDefault();
    if (!kimActionTruck) {
      return;
    }

    setKimActionBusy(true);
    setKimActionError(null);
    setErrorMessage(null);
    setSuccessMessage(null);

    const body =
      mode === "MARK_PROCESSING"
        ? { mode, catatanProses: processNote.trim() }
        : {
            mode,
            ...renewalForm,
            ...(kimActionTruck.jenisMuatan === "LPG"
              ? {}
              : { psvExpiredAt: undefined, bejanaTekanExpiredAt: undefined }),
          };

    try {
      const response = await fetch(
        `/api/trucks/${encodeURIComponent(kimActionTruck.id)}/kim-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const responseBody: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          readApiError(responseBody, "Gagal memperbarui proses KIM."),
        );
      }

      const truckName = kimActionTruck.noPolisi;
      setKimActionTruck(null);
      setSuccessMessage(
        mode === "MARK_PROCESSING"
          ? `Proses perpanjangan KIM ${truckName} berhasil diperbarui.`
          : `Perpanjangan KIM ${truckName} berhasil diterbitkan.`,
      );

      try {
        setTrucks(await requestTruckList());
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? `Pembaruan tersimpan, tetapi tabel gagal dimuat ulang: ${error.message}`
            : "Pembaruan tersimpan, tetapi tabel gagal dimuat ulang.",
        );
      }
    } catch (error) {
      setKimActionError(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui proses KIM.",
      );
    } finally {
      setKimActionBusy(false);
    }
  }

  async function downloadQr() {
    if (!qrTruck) {
      return;
    }

    const canvas = qrCanvasRef.current;
    if (!canvas) {
      setQrErrorMessage("QR Code belum siap diunduh.");
      return;
    }

    setQrErrorMessage(null);
    try {
      await downloadQrStickerPng(canvas, qrTruck);
    } catch (error) {
      setQrErrorMessage(
        error instanceof Error
          ? `Gagal mengunduh stiker QR: ${error.message}`
          : "Gagal mengunduh stiker QR.",
      );
    }
  }

  async function downloadExcel(endpoint: string, fallbackFilename: string) {
    setDownloadBusy(true);
    setErrorMessage(null);

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        const body: unknown = await response.json();
        throw new Error(readApiError(body, "Gagal mengunduh file Excel."));
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition");
      const filename =
        disposition?.match(/filename="?([^";]+)"?/i)?.[1] ?? fallbackFilename;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengunduh file Excel.",
      );
    } finally {
      setDownloadBusy(false);
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setImportFileName(file.name);
    setImportFileError(null);
    setImportRows([]);
    setImportSummary(null);

    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      setImportFileError("Pilih file dengan format .xlsx atau .csv.");
      return;
    }

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        cellDates: true,
      });
      const sheetName = workbook.SheetNames[0];
      const worksheet = sheetName ? workbook.Sheets[sheetName] : undefined;
      if (!worksheet) {
        setImportFileError("File tidak memiliki sheet yang bisa dibaca.");
        return;
      }

      const headerRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        blankrows: false,
        raw: true,
      });
      const headers = (headerRows[0] ?? []).map((value) =>
        typeof value === "string" ? value.trim() : "",
      );
      const missingHeaders = TRUCK_IMPORT_COLUMNS.filter(
        (column) => !headers.includes(column),
      );
      if (missingHeaders.length > 0) {
        setImportFileError(
          `Kolom wajib tidak ditemukan: ${missingHeaders.join(", ")}.`,
        );
        return;
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        worksheet,
        {
          defval: "",
          raw: false,
          dateNF: "yyyy-mm-dd",
          blankrows: true,
        },
      );
      const previewRows = rows
        .map((source, index) => {
          const normalizedSource = Object.fromEntries(
            Object.entries(source).map(([key, value]) => [key.trim(), value]),
          );
          return {
            rowNumber: index + 2,
            source: normalizedSource,
            result: parseTruckImportRow(normalizedSource),
          };
        })
        .filter((row) =>
          Object.values(row.source).some(
            (value) => String(value ?? "").trim() !== "",
          ),
        );

      if (previewRows.length === 0) {
        setImportFileError("File belum berisi baris data untuk diimpor.");
        return;
      }

      setImportRows(previewRows);
    } catch (error) {
      setImportFileError(
        error instanceof Error
          ? `File tidak dapat dibaca: ${error.message}`
          : "File tidak dapat dibaca.",
      );
    }
  }

  async function saveImport() {
    if (!importRows.some((row) => row.result.success)) {
      return;
    }

    setImportBusy(true);
    setImportFileError(null);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/trucks/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(importRows.map((row) => row.source)),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(readApiError(body, "Gagal mengimpor data."));
      }
      if (
        typeof body !== "object" ||
        body === null ||
        !("inserted" in body) ||
        typeof body.inserted !== "number" ||
        !("updated" in body) ||
        typeof body.updated !== "number" ||
        !("failed" in body) ||
        typeof body.failed !== "number" ||
        !("errors" in body) ||
        !Array.isArray(body.errors)
      ) {
        throw new Error("Ringkasan hasil import tidak valid.");
      }

      const summary = body as ImportSummary;
      setImportSummary(summary);
      setSuccessMessage(
        `Import selesai: ${summary.inserted} data baru, ${summary.updated} data diperbarui, ${summary.failed} gagal.`,
      );

      try {
        setTrucks(await requestTruckList());
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? `Import selesai, tetapi daftar truk gagal diperbarui: ${error.message}`
            : "Import selesai, tetapi daftar truk gagal diperbarui.",
        );
      }

      if (summary.failed === 0) {
        setImportModalOpen(false);
      }
    } catch (error) {
      setImportFileError(
        error instanceof Error ? error.message : "Gagal mengimpor data.",
      );
    } finally {
      setImportBusy(false);
    }
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const payload = {
      ...form,
      noPsv: form.jenisMuatan === "LPG" ? form.noPsv : null,
      psvExpiredAt: form.jenisMuatan === "LPG" ? form.psvExpiredAt : null,
      noBejanaTekan:
        form.jenisMuatan === "LPG" ? form.noBejanaTekan : null,
      bejanaTekanExpiredAt:
        form.jenisMuatan === "LPG" ? form.bejanaTekanExpiredAt : null,
    };

    try {
      const response = await fetch(
        editingTruck ? `/api/trucks/${editingTruck.id}` : "/api/trucks",
        {
          method: editingTruck ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          readApiError(body, "Gagal menyimpan data mobil tangki."),
        );
      }

      const savedTruck = body as TruckRecord;
      setTrucks((current) =>
        editingTruck
          ? current.map((truck) =>
              truck.id === savedTruck.id ? savedTruck : truck,
            )
          : [...current, savedTruck].sort((a, b) =>
              a.noPolisi.localeCompare(b.noPolisi),
            ),
      );
      setModalOpen(false);
      setEditingTruck(null);
      setSuccessMessage(
        editingTruck
          ? "Data mobil tangki berhasil diperbarui."
          : "Mobil tangki berhasil ditambahkan.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan data mobil tangki.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteTruck(truck: TruckRecord) {
    if (
      !window.confirm(
        `Hapus mobil tangki ${truck.noPolisi}? Catatan scan terkait juga akan dihapus.`,
      )
    ) {
      return;
    }

    setDeletingId(truck.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`/api/trucks/${truck.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body: unknown = await response.json();
        throw new Error(
          readApiError(body, "Gagal menghapus mobil tangki."),
        );
      }

      setTrucks((current) => current.filter((item) => item.id !== truck.id));
      setSuccessMessage(`${truck.noPolisi} berhasil dihapus.`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menghapus mobil tangki.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  function updateForm<K extends keyof TruckForm>(field: K, value: TruckForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateRenewalForm<K extends keyof KimRenewalForm>(
    field: K,
    value: KimRenewalForm[K],
  ) {
    setRenewalForm((current) => ({ ...current, [field]: value }));
  }

  const validImportCount = importRows.filter(
    (row) => row.result.success,
  ).length;
  const invalidImportCount = importRows.length - validImportCount;

  return (
    <main className="flex-1 bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-800">
                Operasional / Armada
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Manajemen Armada
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Kelola kendaraan, status KIM, dan masa berlaku dokumen.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:ring-offset-2"
            >
              <Plus aria-hidden="true" size={18} />
              Tambah Truk
            </button>
          </div>

          <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              <label className="relative col-span-2 block min-w-0 sm:min-w-64 sm:flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <span className="sr-only">
                  Cari nomor polisi, nama PT, atau nomor KIM
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari no. polisi, nama PT, atau no. KIM"
                  className="min-h-11 w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-sky-600 focus:ring-4 focus:ring-sky-100"
                />
              </label>
              <label className="block min-w-0 sm:w-44">
                <span className="sr-only">Filter status kendaraan</span>
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (isTruckFilter(value)) {
                      setStatusFilter(value);
                    }
                  }}
                  className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-100"
                >
                  <option value="ALL">Semua status</option>
                  <option value="VALID">Valid</option>
                  <option value="WARNING_H10">Warning H-10</option>
                  <option value="EXPIRED">Expired / Diblokir</option>
                  <option value="DALAM_PROSES">KIM Dalam Proses</option>
                </select>
              </label>
              <label className="block min-w-0 sm:w-36">
                <span className="sr-only">Filter jenis muatan</span>
                <select
                  value={cargoFilter}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (value === "ALL" || value === "BBM" || value === "LPG") {
                      setCargoFilter(value);
                    }
                  }}
                  className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-100"
                >
                  <option value="ALL">Semua muatan</option>
                  <option value="BBM">BBM</option>
                  <option value="LPG">LPG</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <button
                type="button"
                onClick={() =>
                  void downloadExcel(
                    "/api/trucks/template",
                    "template-import-kim-itm.xlsx",
                  )
                }
                disabled={downloadBusy}
                className={toolbarActionClassName}
                title="Unduh template Excel"
              >
                <FileSpreadsheet aria-hidden="true" size={16} />
                Template
              </button>
              <button
                type="button"
                onClick={openImportModal}
                className={toolbarActionClassName}
              >
                <Upload aria-hidden="true" size={16} />
                Import
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadExcel(
                    "/api/trucks/export",
                    "laporan-kim-itm.xlsx",
                  )
                }
                disabled={downloadBusy}
                className={toolbarActionClassName}
                title="Unduh laporan Excel"
              >
                <Download aria-hidden="true" size={16} />
                Export
              </button>
              <Link
                href="/trucks/print-qr"
                className={toolbarActionClassName}
              >
                <QrCode aria-hidden="true" size={16} />
                Cetak QR
              </Link>
            </div>
          </div>
        </header>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-bold text-slate-950">Daftar kendaraan</h2>
              <p className="mt-1 text-sm text-slate-500">
                {filteredTrucks.length} dari {trucks.length} mobil tangki
              </p>
            </div>
            {(search || statusFilter !== "ALL" || cargoFilter !== "ALL") && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-sm font-semibold text-sky-800 transition hover:text-sky-950"
              >
                Reset filter
              </button>
            )}
          </div>

          {(errorMessage || successMessage) && (
            <div className="space-y-2 px-5 pt-4">
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  {errorMessage}
                </p>
              )}
              {successMessage && (
                <p
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
                >
                  {successMessage}
                </p>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-[1050px] w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50/95 text-xs uppercase tracking-wider text-slate-500 backdrop-blur">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">No. Polisi</th>
                  <th className="px-5 py-3.5 font-semibold">Nama PT</th>
                  <th className="px-5 py-3.5 font-semibold">Muatan</th>
                  <th className="px-5 py-3.5 font-semibold">Expired Terdekat</th>
                  <th className="px-5 py-3.5 font-semibold">Status Dokumen</th>
                  <th className="px-5 py-3.5 font-semibold">Status Proses KIM</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-slate-500">
                      <span className="inline-flex items-center gap-2">
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          size={18}
                        />
                        Memuat data mobil tangki...
                      </span>
                    </td>
                  </tr>
                ) : filteredTrucks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <CalendarClock
                        aria-hidden="true"
                        className="mx-auto mb-3 text-slate-400"
                        size={30}
                      />
                      <p className="font-semibold text-slate-800">
                        {search || statusFilter !== "ALL" || cargoFilter !== "ALL"
                          ? "Tidak ada kendaraan yang sesuai."
                          : "Belum ada data mobil tangki."}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {search || statusFilter !== "ALL" || cargoFilter !== "ALL"
                          ? "Ubah kata kunci atau reset filter untuk melihat armada lainnya."
                          : "Tambahkan kendaraan untuk mulai memantau dokumennya."}
                      </p>
                      {(search ||
                        statusFilter !== "ALL" ||
                        cargoFilter !== "ALL") && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="mt-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Hapus semua filter
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredTrucks.map((truck) => {
                    const evaluation = evaluateTruckStatus(truck);
                    const status = statusPresentation(evaluation.status);
                    const StatusIcon = status.Icon;

                    return (
                      <tr key={truck.id} className="transition hover:bg-slate-50/80">
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className="font-semibold text-slate-900">
                            {truck.noPolisi}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {truck.merkTahun}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className="font-medium text-slate-800">
                            {truck.namaPt}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            KIM {truck.noKim}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${
                              truck.jenisMuatan === "LPG"
                                ? "border border-sky-200 bg-sky-50 text-sky-800"
                                : "border border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {truck.jenisMuatan}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {truck.kapasitasTangki}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className="font-medium text-slate-800">
                            {evaluation.nearestExpiry.docName}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {formatWitaDate(evaluation.nearestExpiry.date)} ·{" "}
                            {daysLeftLabel(evaluation.nearestExpiry.daysLeft)}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            title={evaluation.issues.join(", ") || undefined}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}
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
                            <StatusIcon aria-hidden="true" size={14} />
                            {status.label}
                          </span>
                          {evaluation.issues.length > 0 && (
                            <span className="mt-1 block max-w-56 truncate text-xs text-slate-500">
                              {evaluation.issues.join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              truck.statusProsesKim === "AKTIF"
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                : truck.statusProsesKim === "DITOLAK"
                                  ? "border border-rose-200 bg-rose-50 text-rose-700"
                                  : "border border-sky-200 bg-sky-50 text-sky-700"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`size-1.5 shrink-0 rounded-full ${
                                truck.statusProsesKim === "AKTIF"
                                  ? "bg-emerald-500"
                                  : truck.statusProsesKim === "DITOLAK"
                                    ? "bg-rose-500"
                                    : "bg-sky-500"
                              }`}
                            />
                            {truck.statusProsesKim.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-white p-1">
                            <button
                              type="button"
                              onClick={() => openQrModal(truck)}
                              aria-label={`QR Code ${truck.noPolisi}`}
                              title="QR Code"
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-sky-50 hover:text-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                            >
                              <QrCode aria-hidden="true" size={17} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openKimActionModal(truck)}
                              aria-label={`Proses KIM ${truck.noPolisi}`}
                              title="Proses KIM"
                              className="rounded-lg p-2 text-sky-700 transition hover:bg-sky-50 focus:outline-none focus:ring-2 focus:ring-sky-500"
                            >
                              <ClipboardList aria-hidden="true" size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(truck)}
                              aria-label={`Edit ${truck.noPolisi}`}
                              title="Edit data"
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                              <Pencil aria-hidden="true" size={17} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteTruck(truck)}
                              disabled={deletingId === truck.id}
                              aria-label={`Hapus ${truck.noPolisi}`}
                              title="Hapus data"
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:cursor-wait disabled:opacity-50"
                            >
                              {deletingId === truck.id ? (
                                <LoaderCircle
                                  aria-hidden="true"
                                  className="animate-spin"
                                  size={17}
                                />
                              ) : (
                                <Trash2 aria-hidden="true" size={17} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="truck-modal-title"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
              <div>
                <h2
                  id="truck-modal-title"
                  className="text-lg font-bold text-slate-950"
                >
                  {editingTruck ? "Edit Mobil Tangki" : "Tambah Mobil Tangki"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Lengkapi data kendaraan dan masa berlaku dokumennya.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Tutup form"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-6 px-5 py-6 sm:px-7">
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  {errorMessage}
                </p>
              )}

              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  Informasi Kendaraan
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClassName}>
                    No. Polisi
                    <input
                      required
                      value={form.noPolisi}
                      onChange={(event) => updateForm("noPolisi", event.target.value)}
                      className={inputClassName}
                    />
                  </label>
                  <label className={labelClassName}>
                    Merk dan Tahun
                    <input
                      required
                      value={form.merkTahun}
                      onChange={(event) =>
                        updateForm("merkTahun", event.target.value)
                      }
                      placeholder="Contoh: HINO - 2023"
                      className={inputClassName}
                    />
                  </label>
                  <label className={labelClassName}>
                    Jenis Muatan
                    <select
                      value={form.jenisMuatan}
                      onChange={(event) => {
                        const jenisMuatan =
                          event.target.value === "LPG" ? "LPG" : "BBM";
                        setForm((current) => ({
                          ...current,
                          jenisMuatan,
                          ...(jenisMuatan === "BBM"
                            ? {
                                noPsv: "",
                                psvExpiredAt: "",
                                noBejanaTekan: "",
                                bejanaTekanExpiredAt: "",
                              }
                            : {}),
                        }));
                      }}
                      className={inputClassName}
                    >
                      <option value="BBM">BBM</option>
                      <option value="LPG">LPG</option>
                    </select>
                  </label>
                  <label className={labelClassName}>
                    Kapasitas Tangki
                    <input
                      required
                      value={form.kapasitasTangki}
                      onChange={(event) =>
                        updateForm("kapasitasTangki", event.target.value)
                      }
                      placeholder="Contoh: 15.000 KG"
                      className={inputClassName}
                    />
                  </label>
                  <label className={`${labelClassName} sm:col-span-2`}>
                    Nama PT
                    <input
                      required
                      value={form.namaPt}
                      onChange={(event) => updateForm("namaPt", event.target.value)}
                      className={inputClassName}
                    />
                  </label>
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  Dokumen KIM dan Kendaraan
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClassName}>
                    No. KIM
                    <input
                      required
                      value={form.noKim}
                      onChange={(event) => updateForm("noKim", event.target.value)}
                      className={inputClassName}
                    />
                  </label>
                  <label className={labelClassName}>
                    KIM Expired
                    <input
                      required
                      type="date"
                      value={form.kimExpiredAt}
                      onChange={(event) =>
                        updateForm("kimExpiredAt", event.target.value)
                      }
                      className={inputClassName}
                    />
                  </label>
                  <label className={labelClassName}>
                    KEUR Expired
                    <input
                      required
                      type="date"
                      value={form.keurExpiredAt}
                      onChange={(event) =>
                        updateForm("keurExpiredAt", event.target.value)
                      }
                      className={inputClassName}
                    />
                  </label>
                  <label className={labelClassName}>
                    STNK Expired
                    <input
                      required
                      type="date"
                      value={form.stnkExpiredAt}
                      onChange={(event) =>
                        updateForm("stnkExpiredAt", event.target.value)
                      }
                      className={inputClassName}
                    />
                  </label>
                </div>
              </div>

              {form.jenisMuatan === "LPG" && (
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">
                    Dokumen Tambahan LPG
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className={labelClassName}>
                      No. PSV
                      <input
                        required
                        value={form.noPsv}
                        onChange={(event) => updateForm("noPsv", event.target.value)}
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      PSV Expired
                      <input
                        required
                        type="date"
                        value={form.psvExpiredAt}
                        onChange={(event) =>
                          updateForm("psvExpiredAt", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      No. Bejana Tekan
                      <input
                        required
                        value={form.noBejanaTekan}
                        onChange={(event) =>
                          updateForm("noBejanaTekan", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      Bejana Tekan Expired
                      <input
                        required
                        type="date"
                        value={form.bejanaTekanExpiredAt}
                        onChange={(event) =>
                          updateForm("bejanaTekanExpiredAt", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                  </div>
                </div>
              )}

              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  Proses KIM
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClassName}>
                    Status Proses
                    <select
                      value={form.statusProsesKim}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (
                          value === "AKTIF" ||
                          value === "DALAM_PROSES" ||
                          value === "DITOLAK"
                        ) {
                          updateForm("statusProsesKim", value);
                        }
                      }}
                      className={inputClassName}
                    >
                      <option value="AKTIF">AKTIF</option>
                      <option value="DALAM_PROSES">DALAM PROSES</option>
                      <option value="DITOLAK">DITOLAK</option>
                    </select>
                  </label>
                  <label className={labelClassName}>
                    Catatan Proses
                    <input
                      value={form.catatanProses}
                      onChange={(event) =>
                        updateForm("catatanProses", event.target.value)
                      }
                      className={inputClassName}
                    />
                  </label>
                </div>
              </div>

              <div className="sticky bottom-0 -mx-5 flex flex-col-reverse gap-3 border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:flex-row sm:justify-end sm:px-7">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {saving && (
                    <LoaderCircle
                      aria-hidden="true"
                      className="animate-spin"
                      size={16}
                    />
                  )}
                  {editingTruck ? "Simpan Perubahan" : "Simpan Mobil Tangki"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !importBusy) {
              setImportModalOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-modal-title"
            className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
              <div>
                <h2
                  id="import-modal-title"
                  className="text-lg font-bold text-slate-950"
                >
                  Import Excel / CSV
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tinjau validasi setiap baris sebelum menyimpan ke database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                disabled={importBusy}
                aria-label="Tutup import"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <div className="space-y-5 px-5 py-6 sm:px-7">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-7 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40">
                <Upload
                  aria-hidden="true"
                  className="mb-2 text-emerald-700"
                  size={25}
                />
                <span className="text-sm font-semibold text-slate-800">
                  {importFileName || "Pilih file .xlsx atau .csv"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Gunakan header dari Template Excel. Tanggal: YYYY-MM-DD.
                </span>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(event) => void handleImportFile(event)}
                  className="sr-only"
                />
              </label>

              {importFileError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  {importFileError}
                </p>
              )}

              {importSummary && importSummary.errors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
                >
                  <p className="font-semibold">Baris yang gagal disimpan</p>
                  <ul className="mt-2 list-inside list-disc space-y-1">
                    {importSummary.errors.map((item, index) => (
                      <li key={`${item.row}-${index}`}>
                        Baris {item.row}
                        {item.noPolisi ? ` (${item.noPolisi})` : ""}: {item.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {importRows.length > 0 && (
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">
                      Preview: {importRows.length} baris
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700">
                        {validImportCount} valid
                      </span>
                      {" · "}
                      <span className="font-semibold text-rose-700">
                        {invalidImportCount} perlu diperbaiki
                      </span>
                    </p>
                  </div>
                  <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
                    <table className="min-w-[1050px] w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Baris</th>
                          <th className="px-3 py-2.5 font-semibold">No. Polisi</th>
                          <th className="px-3 py-2.5 font-semibold">Muatan</th>
                          <th className="px-3 py-2.5 font-semibold">Nama PT</th>
                          <th className="px-3 py-2.5 font-semibold">Exp KIM</th>
                          <th className="px-3 py-2.5 font-semibold">Exp KEUR</th>
                          <th className="px-3 py-2.5 font-semibold">Exp STNK</th>
                          <th className="px-3 py-2.5 font-semibold">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importRows.map((row, index) => {
                          const valid = row.result.success;
                          const data = valid ? row.result.data : null;
                          const error = valid ? null : row.result.error;
                          return (
                            <tr
                              key={`${row.rowNumber}-${index}`}
                              className={
                                valid ? "bg-white" : "bg-rose-50/70"
                              }
                            >
                              <td className="px-3 py-2.5 text-slate-500">
                                {row.rowNumber}
                              </td>
                              <td className="px-3 py-2.5 font-medium text-slate-900">
                                {data?.noPolisi ??
                                  importDisplayValue(row.source.No_Polisi)}
                              </td>
                              <td className="px-3 py-2.5">
                                {data?.jenisMuatan ??
                                  importDisplayValue(row.source.Jenis_Muatan)}
                              </td>
                              <td className="px-3 py-2.5">
                                {data?.namaPt ??
                                  importDisplayValue(row.source.Nama_PT)}
                              </td>
                              <td className="px-3 py-2.5">
                                {importDisplayValue(row.source.Exp_KIM)}
                              </td>
                              <td className="px-3 py-2.5">
                                {importDisplayValue(row.source.Exp_KEUR_KIR)}
                              </td>
                              <td className="px-3 py-2.5">
                                {importDisplayValue(row.source.Exp_STNK)}
                              </td>
                              <td className="max-w-64 px-3 py-2.5">
                                {valid ? (
                                  <span className="font-semibold text-emerald-700">
                                    Valid
                                  </span>
                                ) : (
                                  <span className="text-rose-700">{error}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="sticky bottom-0 -mx-5 flex flex-col-reverse gap-3 border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <p className="text-xs text-slate-500">
                  Dokumen PSV dan Bejana Tekan wajib diisi untuk muatan LPG.
                </p>
                <div className="flex flex-col-reverse gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(false)}
                    disabled={importBusy}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveImport()}
                    disabled={importBusy || validImportCount === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {importBusy ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="animate-spin"
                        size={16}
                      />
                    ) : (
                      <FileSpreadsheet aria-hidden="true" size={16} />
                    )}
                    Simpan ke Database
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {qrTruck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 px-4 py-6 backdrop-blur-xs">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-modal-title"
            className="my-auto max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="qr-modal-title"
                  className="text-xl font-bold text-slate-950"
                >
                  QR Code Mobil Tangki
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Scan untuk memeriksa status dokumen kendaraan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrTruck(null)}
                aria-label="Tutup QR Code"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.14em] text-slate-600">
                KIM IT MANGGIS
              </p>
              <div className="flex justify-center rounded-lg border border-slate-100 bg-white p-2">
                <QRCodeCanvas
                  ref={qrCanvasRef}
                  value={getScanUrl(qrTruck)}
                  size={512}
                  level="M"
                  includeMargin
                  className="h-64 w-64"
                />
              </div>
            </div>
            <div className="mt-5 space-y-1 text-center">
              <p className="text-lg font-bold text-slate-950">
                {qrTruck.noPolisi}
              </p>
              <p className="font-medium text-slate-700">{qrTruck.namaPt}</p>
              <p className="text-sm text-slate-600">
                {qrTruck.jenisMuatan} · {qrTruck.kapasitasTangki}
              </p>
              <p className="text-sm text-slate-500">No. KIM: {qrTruck.noKim}</p>
            </div>

            {qrErrorMessage && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {qrErrorMessage}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-5 sm:flex-row">
              <button
                type="button"
                onClick={() => void downloadQr()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <Download aria-hidden="true" size={17} />
                Download PNG
              </button>
              <a
                href={getScanUrl(qrTruck)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Buka Halaman Scan
              </a>
            </div>
          </section>
        </div>
      )}

      {kimActionTruck && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeKimActionModal();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="kim-action-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
              <div>
                <h2
                  id="kim-action-title"
                  className="text-lg font-bold text-slate-950"
                >
                  Proses Perpanjangan KIM
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {kimActionTruck.noPolisi} · {kimActionTruck.namaPt}
                </p>
              </div>
              <button
                type="button"
                onClick={closeKimActionModal}
                disabled={kimActionBusy}
                aria-label="Tutup proses KIM"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <div className="px-5 pt-5 sm:px-7">
              <div
                role="tablist"
                aria-label="Aksi perpanjangan KIM"
                className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={kimActionTab === "processing"}
                  onClick={() => setKimActionTab("processing")}
                  className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                    kimActionTab === "processing"
                      ? "bg-white text-sky-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tandai Dalam Proses
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={kimActionTab === "renew"}
                  onClick={() => setKimActionTab("renew")}
                  className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                    kimActionTab === "renew"
                      ? "bg-white text-emerald-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Terbitkan Perpanjangan
                </button>
              </div>

              {kimActionError && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  {kimActionError}
                </p>
              )}

              {kimActionTab === "processing" ? (
                <form
                  role="tabpanel"
                  onSubmit={(event) =>
                    void submitKimAction(event, "MARK_PROCESSING")
                  }
                  className="space-y-5 py-5"
                >
                  <label className={labelClassName}>
                    Catatan proses perpanjangan
                    <textarea
                      required
                      minLength={3}
                      maxLength={1000}
                      rows={4}
                      value={processNote}
                      onChange={(event) => setProcessNote(event.target.value)}
                      placeholder="Contoh: Berkas KIR & STNK baru sudah diterima HSSE, menunggu TTD Manager"
                      className={inputClassName}
                    />
                  </label>
                  <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeKimActionModal}
                      disabled={kimActionBusy}
                      className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={kimActionBusy || !processNote.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:cursor-wait disabled:opacity-50"
                    >
                      {kimActionBusy && (
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          size={16}
                        />
                      )}
                      Simpan Status Proses
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  role="tabpanel"
                  onSubmit={(event) => void submitKimAction(event, "RENEW_KIM")}
                  className="space-y-5 py-5"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className={`${labelClassName} sm:col-span-2`}>
                      No. KIM baru
                      <input
                        required
                        value={renewalForm.noKim}
                        onChange={(event) =>
                          updateRenewalForm("noKim", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      Expired KIM baru
                      <input
                        required
                        type="date"
                        value={renewalForm.kimExpiredAt}
                        onChange={(event) =>
                          updateRenewalForm("kimExpiredAt", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      Expired KEUR (KIR) baru
                      <input
                        required
                        type="date"
                        value={renewalForm.keurExpiredAt}
                        onChange={(event) =>
                          updateRenewalForm("keurExpiredAt", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className={labelClassName}>
                      Expired STNK baru
                      <input
                        required
                        type="date"
                        value={renewalForm.stnkExpiredAt}
                        onChange={(event) =>
                          updateRenewalForm("stnkExpiredAt", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </label>
                    {kimActionTruck.jenisMuatan === "LPG" && (
                      <>
                        <label className={labelClassName}>
                          Expired PSV baru
                          <input
                            required
                            type="date"
                            value={renewalForm.psvExpiredAt}
                            onChange={(event) =>
                              updateRenewalForm(
                                "psvExpiredAt",
                                event.target.value,
                              )
                            }
                            className={inputClassName}
                          />
                        </label>
                        <label className={labelClassName}>
                          Expired Bejana Tekan baru
                          <input
                            required
                            type="date"
                            value={renewalForm.bejanaTekanExpiredAt}
                            onChange={(event) =>
                              updateRenewalForm(
                                "bejanaTekanExpiredAt",
                                event.target.value,
                              )
                            }
                            className={inputClassName}
                          />
                        </label>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Penyimpanan perpanjangan mengaktifkan kembali status KIM dan
                    menghapus catatan proses.
                  </p>
                  <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeKimActionModal}
                      disabled={kimActionBusy}
                      className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={kimActionBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-50"
                    >
                      {kimActionBusy && (
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          size={16}
                        />
                      )}
                      Simpan Perpanjangan
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
