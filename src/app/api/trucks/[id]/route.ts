import { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseTruckInput } from "@/lib/truckValidation";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PUT(request: Request, { params }: RouteContext) {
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

  const parsed = parseTruckInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const truck = await prisma.tankTruck.update({
      where: { id },
      data: parsed.data,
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
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return Response.json(
        { error: "Nomor polisi sudah terdaftar pada mobil lain." },
        { status: 409 },
      );
    }

    console.error(`PUT /api/trucks/${id} failed:`, error);
    return Response.json(
      { error: "Gagal memperbarui mobil tangki." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const unauthorized = requireAdminApi(request);
  if (unauthorized) {
    return unauthorized;
  }

  const { id } = await params;
  if (!id) {
    return Response.json({ error: "ID mobil tangki wajib diisi." }, { status: 400 });
  }

  try {
    await prisma.tankTruck.delete({ where: { id } });
    return new Response(null, { status: 204 });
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

    console.error(`DELETE /api/trucks/${id} failed:`, error);
    return Response.json(
      { error: "Gagal menghapus mobil tangki." },
      { status: 500 },
    );
  }
}
