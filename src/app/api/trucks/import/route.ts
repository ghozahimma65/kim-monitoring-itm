import { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createQrToken } from "@/lib/qrToken";
import { parseTruckImportRow } from "@/lib/truckValidation";

type ImportError = {
  row: number;
  noPolisi?: string;
  error: string;
};

function getNoPolisi(value: unknown) {
  if (
    typeof value !== "object" ||
    value === null ||
    !("No_Polisi" in value) ||
    typeof value.No_Polisi !== "string"
  ) {
    return undefined;
  }

  return value.No_Polisi.replace(/\s+/g, " ").trim().toUpperCase() || undefined;
}

function isQrTokenCollision(error: unknown) {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.target;
  return Array.isArray(target)
    ? target.includes("qrToken")
    : typeof target === "string" && target.includes("qrToken");
}

export async function POST(request: Request) {
  const unauthorized = requireAdminApi(request);
  if (unauthorized) {
    return unauthorized;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  if (!Array.isArray(body)) {
    return Response.json(
      { error: "Data import harus berupa array baris Excel." },
      { status: 400 },
    );
  }

  let inserted = 0;
  let updated = 0;
  const errors: ImportError[] = [];

  for (const [index, row] of body.entries()) {
    const rowNumber = index + 2;
    const parsed = parseTruckImportRow(row);
    if (!parsed.success) {
      errors.push({
        row: rowNumber,
        noPolisi: getNoPolisi(row),
        error: parsed.error,
      });
      continue;
    }

    try {
      const existing = await prisma.tankTruck.findUnique({
        where: { noPolisi: parsed.data.noPolisi },
        select: { id: true },
      });

      let saved = false;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await prisma.tankTruck.upsert({
            where: { noPolisi: parsed.data.noPolisi },
            update: parsed.data,
            create: { ...parsed.data, qrToken: createQrToken() },
          });
          saved = true;
          break;
        } catch (error) {
          if (!isQrTokenCollision(error)) {
            throw error;
          }
        }
      }

      if (!saved) {
        throw new Error("Tidak berhasil membuat qrToken unik.");
      }

      if (existing) {
        updated += 1;
      } else {
        inserted += 1;
      }
    } catch (error) {
      console.error(`POST /api/trucks/import row ${rowNumber} failed:`, error);
      errors.push({
        row: rowNumber,
        noPolisi: parsed.data.noPolisi,
        error:
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
            ? "Terjadi konflik data unik saat menyimpan baris."
            : "Gagal menyimpan baris ke database.",
      });
    }
  }

  return Response.json({
    inserted,
    updated,
    failed: errors.length,
    errors,
  });
}
