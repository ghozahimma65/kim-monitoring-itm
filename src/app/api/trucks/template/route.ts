import * as XLSX from "xlsx";
import { requireAdminApi } from "@/lib/auth";
import { TRUCK_IMPORT_COLUMNS } from "@/lib/truckValidation";

const exampleRows = [
  [
    "DK 0001 XX",
    "HINO - 2023",
    "BBM",
    "16.000 LITER",
    "CONTOH TRANSPORT BBM",
    "001/HSSE/ITM/I/2026",
    "2027-01-31",
    "2027-03-31",
    "2027-06-30",
    "",
    "",
    "",
    "",
    "AKTIF",
    "",
  ],
  [
    "DK 0002 XX",
    "MITSUBISHI FUSO - 2024",
    "LPG",
    "15.000 KG",
    "CONTOH TRANSPORT LPG",
    "002/HSSE/ITM/I/2026",
    "2027-02-28",
    "2027-04-30",
    "2027-07-31",
    "PSV-CONTOH-002",
    "2027-03-31",
    "BT-CONTOH-002",
    "2027-03-31",
    "AKTIF",
    "",
  ],
];

export async function GET(request: Request) {
  const unauthorized = requireAdminApi(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const worksheet = XLSX.utils.aoa_to_sheet([
      [...TRUCK_IMPORT_COLUMNS],
      ...exampleRows,
    ]);
    worksheet["!cols"] = TRUCK_IMPORT_COLUMNS.map((column) => ({
      wch: Math.max(column.length + 2, 18),
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Template Import");
    const buffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "buffer",
    });

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="template-import-kim-itm.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/trucks/template failed:", error);
    return Response.json(
      { error: "Gagal membuat template Excel." },
      { status: 500 },
    );
  }
}
