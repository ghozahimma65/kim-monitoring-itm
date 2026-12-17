import * as XLSX from "xlsx";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateTruckStatus } from "@/lib/kimChecker";

function formatDate(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : "";
}

function witaDateForFilename() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const valueFor = (type: string) => {
    const value = parts.find((part) => part.type === type)?.value;
    if (!value) {
      throw new Error(`Could not determine ${type} in WITA.`);
    }
    return value;
  };

  return `${valueFor("year")}-${valueFor("month")}-${valueFor("day")}`;
}

export async function GET(request: Request) {
  const unauthorized = requireAdminApi(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const trucks = await prisma.tankTruck.findMany({
      orderBy: { noPolisi: "asc" },
    });
    const headers = [
      "ID",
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
      "QR_Token",
      "Created_At",
      "Updated_At",
      "Status_Dokumen",
      "Expired_Terdekat",
      "Sisa_Hari",
      "Detail_Masalah",
    ];
    const rows = trucks.map((truck) => {
      const evaluation = evaluateTruckStatus(truck);
      return [
        truck.id,
        truck.noPolisi,
        truck.merkTahun,
        truck.jenisMuatan,
        truck.kapasitasTangki,
        truck.namaPt,
        truck.noKim,
        formatDate(truck.kimExpiredAt),
        formatDate(truck.keurExpiredAt),
        formatDate(truck.stnkExpiredAt),
        truck.noPsv ?? "",
        formatDate(truck.psvExpiredAt),
        truck.noBejanaTekan ?? "",
        formatDate(truck.bejanaTekanExpiredAt),
        truck.statusProsesKim,
        truck.catatanProses ?? "",
        truck.qrToken,
        truck.createdAt.toISOString(),
        truck.updatedAt.toISOString(),
        evaluation.status,
        `${evaluation.nearestExpiry.docName} - ${formatDate(evaluation.nearestExpiry.date)}`,
        evaluation.nearestExpiry.daysLeft,
        evaluation.issues.join("; "),
      ];
    });
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    worksheet["!cols"] = headers.map((header) => ({
      wch: Math.min(Math.max(header.length + 2, 16), 36),
    }));
    worksheet["!autofilter"] = {
      ref: `A1:${XLSX.utils.encode_col(headers.length - 1)}${rows.length + 1}`,
    };

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan KIM");
    const buffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "buffer",
    });
    const filename = `laporan-kim-itm-${witaDateForFilename()}.xlsx`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/trucks/export failed:", error);
    return Response.json(
      { error: "Gagal membuat laporan Excel." },
      { status: 500 },
    );
  }
}
