import { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? null
    : date;
}

function parseRequiredText(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const text = value.trim();
  return text.length > 0 ? text : null;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const unauthorized = requireAdminApi(request);
  if (unauthorized) {
    return unauthorized;
  }

  const { id } = await params;
  if (!id) {
    return Response.json({ error: "ID mobil tangki wajib diisi." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  if (!isRecord(body)) {
    return Response.json({ error: "Data permintaan tidak valid." }, { status: 400 });
  }

  if (body.mode === "MARK_PROCESSING") {
    const catatanProses = parseRequiredText(body.catatanProses);
    if (!catatanProses) {
      return Response.json(
        { error: "Catatan proses KIM wajib diisi." },
        { status: 400 },
      );
    }
    if (catatanProses.length > 1000) {
      return Response.json(
        { error: "Catatan proses KIM tidak boleh lebih dari 1000 karakter." },
        { status: 400 },
      );
    }

    try {
      const truck = await prisma.tankTruck.update({
        where: { id },
        data: { statusProsesKim: "DALAM_PROSES", catatanProses },
      });
      return Response.json(truck);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        return Response.json(
          { error: "Mobil tangki tidak ditemukan." },
          { status: 404 },
        );
      }

      console.error(`PATCH /api/trucks/${id}/kim-status failed:`, error);
      return Response.json(
        { error: "Gagal memperbarui status proses KIM." },
        { status: 500 },
      );
    }
  }

  if (body.mode === "RENEW_KIM") {
    const noKim = parseRequiredText(body.noKim);
    const kimExpiredAt = parseDate(body.kimExpiredAt);
    const keurExpiredAt = parseDate(body.keurExpiredAt);
    const stnkExpiredAt = parseDate(body.stnkExpiredAt);

    if (!noKim || !kimExpiredAt || !keurExpiredAt || !stnkExpiredAt) {
      return Response.json(
        {
          error:
            "No. KIM dan tanggal expired KIM, KEUR, serta STNK wajib diisi dengan format YYYY-MM-DD.",
        },
        { status: 400 },
      );
    }

    try {
      const existingTruck = await prisma.tankTruck.findUnique({
        where: { id },
        select: { jenisMuatan: true },
      });
      if (!existingTruck) {
        return Response.json(
          { error: "Mobil tangki tidak ditemukan." },
          { status: 404 },
        );
      }

      const baseData: Prisma.TankTruckUpdateInput = {
        noKim,
        kimExpiredAt,
        keurExpiredAt,
        stnkExpiredAt,
        statusProsesKim: "AKTIF",
        catatanProses: null,
      };

      let data = baseData;
      if (existingTruck.jenisMuatan === "LPG") {
        const psvExpiredAt = parseDate(body.psvExpiredAt);
        const bejanaTekanExpiredAt = parseDate(body.bejanaTekanExpiredAt);
        if (!psvExpiredAt || !bejanaTekanExpiredAt) {
          return Response.json(
            {
              error:
                "Tanggal expired PSV dan Bejana Tekan wajib diisi untuk mobil LPG.",
            },
            { status: 400 },
          );
        }
        data = { ...baseData, psvExpiredAt, bejanaTekanExpiredAt };
      }

      const truck = await prisma.tankTruck.update({ where: { id }, data });
      return Response.json(truck);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        return Response.json(
          { error: "Mobil tangki tidak ditemukan." },
          { status: 404 },
        );
      }

      console.error(`PATCH /api/trucks/${id}/kim-status failed:`, error);
      return Response.json(
        { error: "Gagal menyimpan perpanjangan KIM." },
        { status: 500 },
      );
    }
  }

  return Response.json(
    { error: "Mode aksi harus MARK_PROCESSING atau RENEW_KIM." },
    { status: 400 },
  );
}
