export type TruckInput = {
  noPolisi: string;
  merkTahun: string;
  jenisMuatan: "BBM" | "LPG";
  kapasitasTangki: string;
  namaPt: string;
  noKim: string;
  kimExpiredAt: Date;
  keurExpiredAt: Date;
  stnkExpiredAt: Date;
  noPsv: string | null;
  psvExpiredAt: Date | null;
  noBejanaTekan: string | null;
  bejanaTekanExpiredAt: Date | null;
  statusProsesKim: "AKTIF" | "DALAM_PROSES" | "DITOLAK";
  catatanProses: string | null;
};

export type TruckInputResult =
  | { success: true; data: TruckInput }
  | { success: false; error: string };

export const TRUCK_IMPORT_COLUMNS = [
  "No_Polisi",
  "Merk_Tahun",
  "Jenis_Muatan",
  "Kapasitas_Tangki",
  "Nama_PT",
  "No_KIM",
  "Exp_KIM",
  "Exp_KEUR_KIR",
  "Exp_STNK",
  "No_PSV",
  "Exp_PSV",
  "No_Bejana_Tekan",
  "Exp_Bejana_Tekan",
  "Status_Proses_KIM",
  "Catatan_Proses",
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function readRequiredText(
  record: Record<string, unknown>,
  field: string,
): string | null {
  const value = record[field];
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  return value.trim();
}

function readOptionalText(
  record: Record<string, unknown>,
  field: string,
): { valid: true; value: string | null } | { valid: false } {
  const value = record[field];
  if (value === undefined || value === null || value === "") {
    return { valid: true, value: null };
  }

  if (typeof value !== "string") {
    return { valid: false };
  }

  const trimmed = value.trim();
  return { valid: true, value: trimmed === "" ? null : trimmed };
}

function readDate(
  record: Record<string, unknown>,
  field: string,
): Date | null {
  const value = record[field];
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

export function parseTruckInput(value: unknown): TruckInputResult {
  const record = asRecord(value);
  if (!record) {
    return { success: false, error: "Data truk harus berupa objek." };
  }

  const requiredTextFields = [
    "noPolisi",
    "merkTahun",
    "kapasitasTangki",
    "namaPt",
    "noKim",
  ] as const;
  const requiredText: Record<string, string> = {};

  for (const field of requiredTextFields) {
    const text = readRequiredText(record, field);
    if (!text) {
      return {
        success: false,
        error: `Field ${field} wajib diisi.`,
      };
    }
    requiredText[field] = text;
  }

  const jenisMuatan = record.jenisMuatan;
  if (jenisMuatan !== "BBM" && jenisMuatan !== "LPG") {
    return { success: false, error: "Jenis muatan harus BBM atau LPG." };
  }

  const dateFields = [
    ["kimExpiredAt", "KIM"],
    ["keurExpiredAt", "KEUR"],
    ["stnkExpiredAt", "STNK"],
  ] as const;
  const dates: Record<string, Date> = {};

  for (const [field, label] of dateFields) {
    const date = readDate(record, field);
    if (!date) {
      return {
        success: false,
        error: `Tanggal expired ${label} tidak valid.`,
      };
    }
    dates[field] = date;
  }

  let noPsv: string | null = null;
  let psvExpiredAt: Date | null = null;
  let noBejanaTekan: string | null = null;
  let bejanaTekanExpiredAt: Date | null = null;

  if (jenisMuatan === "LPG") {
    const psvNumber = readRequiredText(record, "noPsv");
    const bejanaNumber = readRequiredText(record, "noBejanaTekan");
    psvExpiredAt = readDate(record, "psvExpiredAt");
    bejanaTekanExpiredAt = readDate(record, "bejanaTekanExpiredAt");

    if (!psvNumber || !psvExpiredAt) {
      return {
        success: false,
        error: "Nomor dan tanggal expired PSV wajib diisi untuk truk LPG.",
      };
    }
    if (!bejanaNumber || !bejanaTekanExpiredAt) {
      return {
        success: false,
        error:
          "Nomor dan tanggal expired Bejana Tekan wajib diisi untuk truk LPG.",
      };
    }

    noPsv = psvNumber;
    noBejanaTekan = bejanaNumber;
  } else {
    const optionalFields = [
      "noPsv",
      "psvExpiredAt",
      "noBejanaTekan",
      "bejanaTekanExpiredAt",
    ];
    for (const field of optionalFields) {
      const fieldValue = record[field];
      if (fieldValue !== undefined && fieldValue !== null && fieldValue !== "") {
        return {
          success: false,
          error: "Dokumen PSV dan Bejana Tekan hanya berlaku untuk truk LPG.",
        };
      }
    }
  }

  const statusProsesKim =
    record.statusProsesKim === undefined ? "AKTIF" : record.statusProsesKim;
  if (
    statusProsesKim !== "AKTIF" &&
    statusProsesKim !== "DALAM_PROSES" &&
    statusProsesKim !== "DITOLAK"
  ) {
    return { success: false, error: "Status proses KIM tidak valid." };
  }

  const catatanProses = readOptionalText(record, "catatanProses");
  if (!catatanProses.valid) {
    return { success: false, error: "Catatan proses harus berupa teks." };
  }

  return {
    success: true,
    data: {
      noPolisi: requiredText.noPolisi.replace(/\s+/g, " ").toUpperCase(),
      merkTahun: requiredText.merkTahun,
      jenisMuatan,
      kapasitasTangki: requiredText.kapasitasTangki,
      namaPt: requiredText.namaPt,
      noKim: requiredText.noKim,
      kimExpiredAt: dates.kimExpiredAt,
      keurExpiredAt: dates.keurExpiredAt,
      stnkExpiredAt: dates.stnkExpiredAt,
      noPsv,
      psvExpiredAt,
      noBejanaTekan,
      bejanaTekanExpiredAt,
      statusProsesKim,
      catatanProses: catatanProses.value,
    },
  };
}

export function parseTruckImportRow(value: unknown): TruckInputResult {
  const record = asRecord(value);
  if (!record) {
    return { success: false, error: "Baris Excel harus berupa objek." };
  }

  const missingColumn = TRUCK_IMPORT_COLUMNS.find(
    (column) => !Object.hasOwn(record, column),
  );
  if (missingColumn) {
    return {
      success: false,
      error: `Kolom ${missingColumn} tidak ditemukan.`,
    };
  }

  return parseTruckInput({
    noPolisi: record.No_Polisi,
    merkTahun: record.Merk_Tahun,
    jenisMuatan: record.Jenis_Muatan,
    kapasitasTangki: record.Kapasitas_Tangki,
    namaPt: record.Nama_PT,
    noKim: record.No_KIM,
    kimExpiredAt: record.Exp_KIM,
    keurExpiredAt: record.Exp_KEUR_KIR,
    stnkExpiredAt: record.Exp_STNK,
    noPsv: record.No_PSV,
    psvExpiredAt: record.Exp_PSV,
    noBejanaTekan: record.No_Bejana_Tekan,
    bejanaTekanExpiredAt: record.Exp_Bejana_Tekan,
    statusProsesKim:
      record.Status_Proses_KIM === ""
        ? undefined
        : record.Status_Proses_KIM,
    catatanProses: record.Catatan_Proses,
  });
}
