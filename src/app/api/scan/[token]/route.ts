import { prisma } from "@/lib/prisma";
import { evaluateTruckStatus } from "@/lib/kimChecker";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(_: Request, { params }: RouteContext) {
  const { token } = await params;

  if (!token.trim()) {
    return Response.json({ error: "Token QR wajib diisi." }, { status: 400 });
  }

  try {
    const truck = await prisma.tankTruck.findUnique({
      where: { qrToken: token },
      select: {
        id: true,
        noPolisi: true,
        namaPt: true,
        merkTahun: true,
        jenisMuatan: true,
        kapasitasTangki: true,
        noKim: true,
        kimExpiredAt: true,
        keurExpiredAt: true,
        stnkExpiredAt: true,
        noPsv: true,
        psvExpiredAt: true,
        noBejanaTekan: true,
        bejanaTekanExpiredAt: true,
        statusProsesKim: true,
        catatanProses: true,
      },
    });

    if (!truck) {
      return Response.json(
        { error: "QR Code tidak dikenal atau kendaraan tidak terdaftar." },
        { status: 404 },
      );
    }

    const checkedAt = new Date();
    const evaluation = evaluateTruckStatus(truck, checkedAt);
    const recentLog = await prisma.scanLog.findFirst({
      where: {
        truckId: truck.id,
        scannedAt: { gte: new Date(checkedAt.getTime() - 60 * 1000) },
      },
      select: { id: true },
    });

    if (!recentLog) {
      await prisma.scanLog.create({
        data: {
          truckId: truck.id,
          statusHasil: evaluation.status,
          detailMasalah:
            evaluation.issues.length > 0 ? evaluation.issues.join("; ") : null,
        },
      });
    }

    return Response.json({ truck, evaluation, checkedAt: checkedAt.toISOString() });
  } catch (error) {
    console.error("GET /api/scan/[token] failed:", error);
    return Response.json(
      { error: "Gagal memeriksa status mobil tangki." },
      { status: 500 },
    );
  }
}
