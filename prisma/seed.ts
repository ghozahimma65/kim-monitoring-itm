import { randomUUID } from "node:crypto";
import { Prisma } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/password";

function daysFromToday(days: number) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

const trucks: Omit<Prisma.TankTruckCreateInput, "qrToken">[] = [
  {
    noPolisi: "DK 8735 DQ",
    merkTahun: "HINO - 2023",
    jenisMuatan: "LPG",
    kapasitasTangki: "15.000 KG",
    namaPt: "CANDRA KARYA GAS",
    noKim: "703/HSSE/ITM/VIII/2026",
    kimExpiredAt: new Date("2027-08-31T00:00:00.000Z"),
    keurExpiredAt: new Date("2026-12-29T00:00:00.000Z"),
    stnkExpiredAt: new Date("2026-12-07T00:00:00.000Z"),
    noPsv: "PSV-CG-2023-08735",
    psvExpiredAt: new Date("2026-09-11T00:00:00.000Z"),
    noBejanaTekan: "BT-CG-2023-08735",
    bejanaTekanExpiredAt: new Date("2026-09-11T00:00:00.000Z"),
  },
  {
    noPolisi: "DK 8124 QZ",
    merkTahun: "MITSUBISHI FUSO - 2022",
    jenisMuatan: "LPG",
    kapasitasTangki: "15.000 KG",
    namaPt: "PERTAMINA PATRANIAGA",
    noKim: "118/HSSE/ITM/IV/2026",
    kimExpiredAt: daysFromToday(180),
    keurExpiredAt: daysFromToday(120),
    stnkExpiredAt: daysFromToday(240),
    noPsv: "PSV-PP-2022-08124",
    psvExpiredAt: daysFromToday(150),
    noBejanaTekan: "BT-PP-2022-08124",
    bejanaTekanExpiredAt: daysFromToday(150),
  },
  {
    noPolisi: "DK 9045 AB",
    merkTahun: "HINO - 2021",
    jenisMuatan: "BBM",
    kapasitasTangki: "16.000 LITER",
    namaPt: "TIRTA NUSA ENERGI",
    noKim: "224/HSSE/ITM/VI/2026",
    kimExpiredAt: daysFromToday(120),
    keurExpiredAt: daysFromToday(90),
    stnkExpiredAt: daysFromToday(10),
    noPsv: "PSV-TNE-2021-09045",
    psvExpiredAt: daysFromToday(100),
    noBejanaTekan: "BT-TNE-2021-09045",
    bejanaTekanExpiredAt: daysFromToday(100),
  },
  {
    noPolisi: "DK 8563 CL",
    merkTahun: "ISUZU GIGA - 2020",
    jenisMuatan: "BBM",
    kapasitasTangki: "16.000 LITER",
    namaPt: "BALI PETRO LOGISTIK",
    noKim: "519/HSSE/ITM/XII/2025",
    kimExpiredAt: daysFromToday(20),
    keurExpiredAt: daysFromToday(100),
    stnkExpiredAt: daysFromToday(180),
    noPsv: "PSV-BPL-2020-08563",
    psvExpiredAt: daysFromToday(100),
    noBejanaTekan: "BT-BPL-2020-08563",
    bejanaTekanExpiredAt: daysFromToday(100),
    statusProsesKim: "DALAM_PROSES",
    catatanProses:
      "Perpanjangan KIM sedang diverifikasi HSSE; dokumen pendukung telah diserahkan.",
  },
  {
    noPolisi: "DK 9321 MN",
    merkTahun: "HINO - 2024",
    jenisMuatan: "BBM",
    kapasitasTangki: "16.000 LITER",
    namaPt: "SAMUDRA BAHARI TRANSPORT",
    noKim: "642/HSSE/ITM/X/2026",
    kimExpiredAt: daysFromToday(180),
    keurExpiredAt: daysFromToday(150),
    stnkExpiredAt: daysFromToday(210),
    noPsv: "PSV-SBT-2024-09321",
    psvExpiredAt: daysFromToday(150),
    noBejanaTekan: "BT-SBT-2024-09321",
    bejanaTekanExpiredAt: daysFromToday(150),
  },
];

async function main() {
  for (const truck of trucks) {
    await prisma.tankTruck.upsert({
      where: { noPolisi: truck.noPolisi },
      update: truck,
      create: { ...truck, qrToken: randomUUID() },
    });
  }

  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      password: hashPassword("admin123"),
      role: "ADMIN_HSSE",
    },
  });

  console.log(`Seeded ${trucks.length} tank trucks.`);
}

main()
  .catch((error: unknown) => {
    console.error("Gagal menjalankan seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
