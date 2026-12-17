import { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createQrToken } from "@/lib/qrToken";
import { parseTruckInput } from "@/lib/truckValidation";

function isUniqueConstraintOn(error: unknown, field: string) {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes(field);
  }

  return typeof target === "string" && target.includes(field);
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

    return Response.json(trucks);
  } catch (error) {
    console.error("GET /api/trucks failed:", error);
    return Response.json(
      { error: "Gagal mengambil daftar mobil tangki." },
      { status: 500 },
    );
  }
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

  const parsed = parseTruckInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const existingTruck = await prisma.tankTruck.findUnique({
      where: { noPolisi: parsed.data.noPolisi },
      select: { id: true },
    });
    if (existingTruck) {
      return Response.json(
        { error: "Nomor polisi sudah terdaftar." },
        { status: 409 },
      );
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const truck = await prisma.tankTruck.create({
          data: { ...parsed.data, qrToken: createQrToken() },
        });

        return Response.json(truck, { status: 201 });
      } catch (error) {
        if (isUniqueConstraintOn(error, "qrToken")) {
          continue;
        }
        if (isUniqueConstraintOn(error, "noPolisi")) {
          return Response.json(
            { error: "Nomor polisi sudah terdaftar." },
            { status: 409 },
          );
        }
        throw error;
      }
    }

    return Response.json(
      { error: "Token QR unik tidak dapat dibuat. Silakan coba lagi." },
      { status: 503 },
    );
  } catch (error) {
    console.error("POST /api/trucks failed:", error);
    return Response.json(
      { error: "Gagal menyimpan mobil tangki." },
      { status: 500 },
    );
  }
}
