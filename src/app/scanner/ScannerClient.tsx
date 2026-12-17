"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  ScanLine,
  Upload,
  XCircle,
} from "lucide-react";
import {
  evaluateDocumentExpiry,
  type TruckStatus,
} from "@/lib/kimChecker";

type ScannedTruck = {
  id: string;
  noPolisi: string;
  namaPt: string;
  merkTahun: string;
  jenisMuatan: string;
  kapasitasTangki: string;
  noKim: string;
  kimExpiredAt: string;
  keurExpiredAt: string;
  stnkExpiredAt: string;
  psvExpiredAt: string | null;
  bejanaTekanExpiredAt: string | null;
  statusProsesKim: string;
  catatanProses: string | null;
};

type ScanResult = {
  truck: ScannedTruck;
  evaluation: {
    status: TruckStatus;
    issues: string[];
    nearestExpiry: {
      docName: string;
      date: string;
      daysLeft: number;
    };
  };
  checkedAt: string;
};

type CameraState = "idle" | "starting" | "scanning" | "checking" | "result" | "error";

const scannerElementId = "kim-camera-reader";

const statusPresentation: Record<
  TruckStatus,
  { title: string; className: string }
> = {
  VALID: {
    title: "IZIN MASUK VALID — DOKUMEN LENGKAP",
    className: "border-emerald-300 bg-emerald-700 text-white",
  },
  WARNING_H10: {
    title: "PERINGATAN H-10 — WAJIB AJUKAN PERPANJANGAN",
    className: "border-amber-300 bg-amber-400 text-amber-950",
  },
  EXPIRED: {
    title: "DITOLAK / EXPIRED — DOKUMEN MATI",
    className: "border-rose-300 bg-rose-700 text-white",
  },
};

const documentStatusLabel: Record<TruckStatus, string> = {
  VALID: "BERLAKU",
  WARNING_H10: "SEGERA HABIS",
  EXPIRED: "EXPIRED",
};

const documentStatusClass: Record<TruckStatus, string> = {
  VALID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  WARNING_H10: "border-amber-200 bg-amber-50 text-amber-800",
  EXPIRED: "border-rose-200 bg-rose-50 text-rose-700",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readError(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : fallback;
}

function isTruckStatus(value: unknown): value is TruckStatus {
  return value === "VALID" || value === "WARNING_H10" || value === "EXPIRED";
}

function isScanResult(value: unknown): value is ScanResult {
  if (!isRecord(value) || !isRecord(value.truck) || !isRecord(value.evaluation)) {
    return false;
  }
  const truck = value.truck;
  const evaluation = value.evaluation;
  const nearest = evaluation.nearestExpiry;

  return (
    typeof truck.id === "string" &&
    typeof truck.noPolisi === "string" &&
    typeof truck.namaPt === "string" &&
    typeof truck.merkTahun === "string" &&
    typeof truck.jenisMuatan === "string" &&
    typeof truck.kapasitasTangki === "string" &&
    typeof truck.noKim === "string" &&
    typeof truck.kimExpiredAt === "string" &&
    typeof truck.keurExpiredAt === "string" &&
    typeof truck.stnkExpiredAt === "string" &&
    (typeof truck.psvExpiredAt === "string" || truck.psvExpiredAt === null) &&
    (typeof truck.bejanaTekanExpiredAt === "string" ||
      truck.bejanaTekanExpiredAt === null) &&
    typeof truck.statusProsesKim === "string" &&
    (typeof truck.catatanProses === "string" || truck.catatanProses === null) &&
    isTruckStatus(evaluation.status) &&
    Array.isArray(evaluation.issues) &&
    evaluation.issues.every((issue) => typeof issue === "string") &&
    isRecord(nearest) &&
    typeof nearest.docName === "string" &&
    typeof nearest.date === "string" &&
    typeof nearest.daysLeft === "number" &&
    typeof value.checkedAt === "string"
  );
}

function extractQrToken(rawValue: string) {
  const value = rawValue.trim();
  if (!value) {
    return null;
  }

  if (/^https?:\/\//i.test(value) || value.startsWith("/")) {
    try {
      const url = new URL(value, "https://scanner.invalid");
      const segments = url.pathname.split("/").filter(Boolean);
      const scanSegment = segments.findIndex((segment) => segment === "scan");
      if (scanSegment < 0 || !segments[scanSegment + 1]) {
        return null;
      }
      return decodeURIComponent(segments[scanSegment + 1]);
    } catch {
      return null;
    }
  }

  return value;
}

function formatIndonesianDate(date: Date | string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(new Date(date));
}

export default function ScannerClient() {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const startPromiseRef = useRef<Promise<null> | null>(null);
  const startInProgressRef = useRef(false);
  const mountedRef = useRef(false);
  const scanHandledRef = useRef(false);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [lastDecodedText, setLastDecodedText] = useState<string | null>(null);
  const [debugError, setDebugError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const scanner = scannerRef.current;
      if (scanner) {
        void (async () => {
          if (startPromiseRef.current) {
            try {
              await startPromiseRef.current;
            } catch (error) {
              console.error("Camera startup ended during cleanup:", error);
            }
          }
          if (scanner.isScanning) {
            await scanner.stop();
          }
          scanner.clear();
        })().catch((error: unknown) =>
          console.error("Failed to stop camera scanner:", error),
        );
      }

      const audioContext = audioContextRef.current;
      if (audioContext && audioContext.state !== "closed") {
        void audioContext
          .close()
          .catch((error: unknown) =>
            console.error("Failed to close scanner audio context:", error),
          );
      }
    };
  }, []);

  async function getScannerInstance() {
    if (scannerRef.current) {
      return scannerRef.current;
    }

    const { Html5Qrcode, Html5QrcodeSupportedFormats } =
      await import("html5-qrcode");
    const scanner = new Html5Qrcode(scannerElementId, {
      verbose: false,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    scannerRef.current = scanner;
    return scanner;
  }

  async function prepareAudio() {
    try {
      const audioContext =
        audioContextRef.current ?? new window.AudioContext();
      audioContextRef.current = audioContext;
      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }
    } catch (error) {
      if (mountedRef.current) {
        setAudioError(
          error instanceof Error
            ? `Suara beep tidak tersedia: ${error.message}`
            : "Suara beep tidak tersedia pada perangkat ini.",
        );
      }
    }
  }

  function playBeep() {
    const audioContext = audioContextRef.current;
    if (!audioContext || audioContext.state === "closed") {
      return;
    }

    try {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startAt = audioContext.currentTime;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.16);
      oscillator.frequency.setValueAtTime(880, startAt);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.17);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    } catch (error) {
      if (mountedRef.current) {
        setAudioError(
          error instanceof Error
            ? `Gagal memainkan suara beep: ${error.message}`
            : "Gagal memainkan suara beep.",
        );
      }
    }
  }

  async function stopCamera() {
    const scanner = scannerRef.current;
    if (scanner?.isScanning) {
      await scanner.stop();
    }
    scanner?.clear();
  }

  async function handleQrCode(decodedText: string) {
    if (!mountedRef.current || scanHandledRef.current) {
      return;
    }
    scanHandledRef.current = true;
    setLastDecodedText(decodedText);
    setDebugError(null);
    playBeep();
    setCameraState("checking");
    setCameraError(null);
    setScanResult(null);

    let failureStage = "Menghentikan kamera";
    try {
      await stopCamera();
      failureStage = "Mengekstrak token";
      const token = extractQrToken(decodedText);
      if (!token) {
        throw new Error(
          "Token tidak ditemukan. QR harus berisi URL /scan/[token] atau token mentah.",
        );
      }

      failureStage = "Memanggil API scan";
      const response = await fetch(`/api/scan/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status}: ${readError(body, "Gagal memeriksa QR Code.")}`,
        );
      }
      if (!isScanResult(body)) {
        throw new Error("Respons pemeriksaan QR Code tidak valid.");
      }

      if (mountedRef.current) {
        setScanResult(body);
        setCameraState("result");
      }
    } catch (error) {
      if (mountedRef.current) {
        const message =
          error instanceof Error ? error.message : "Gagal memeriksa QR Code.";
        setDebugError(`${failureStage}: ${message}`);
        setCameraError(
          message,
        );
        setCameraState("error");
      }
    }
  }

  async function startScanner() {
    if (
      !mountedRef.current ||
      startInProgressRef.current ||
      scannerRef.current?.isScanning
    ) {
      return;
    }

    startInProgressRef.current = true;
    scanHandledRef.current = false;
    setCameraError(null);
    setAudioError(null);
    setLastDecodedText(null);
    setDebugError(null);
    setScanResult(null);
    setCameraState("starting");
    await prepareAudio();

    try {
      if (!mountedRef.current) {
        return;
      }
      const scanner = await getScannerInstance();
      if (!mountedRef.current) {
        return;
      }

      const startPromise = scanner.start(
        { facingMode: "environment" },
        {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const size = Math.floor(
              Math.min(viewfinderWidth, viewfinderHeight) * 0.82,
            );
            return { width: size, height: size };
          },
        },
        (decodedText) => void handleQrCode(decodedText),
        () => {},
      );
      startPromiseRef.current = startPromise;
      await startPromise;
      startPromiseRef.current = null;
      if (mountedRef.current) {
        setCameraState("scanning");
      }
    } catch (error) {
      startPromiseRef.current = null;
      const scanner = scannerRef.current;
      if (scanner) {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
          scanner.clear();
        } catch (cleanupError) {
          console.error("Failed to clean up camera after startup error:", cleanupError);
        }
      }
      if (mountedRef.current) {
        const message =
          error instanceof Error
            ? `Kamera tidak dapat diaktifkan: ${error.message}`
            : "Kamera tidak dapat diaktifkan. Periksa izin kamera perangkat.";
        setDebugError(`Kamera: ${message}`);
        setCameraError(
          message,
        );
        setCameraState("error");
      }
    } finally {
      startInProgressRef.current = false;
    }
  }

  async function handleQrImageFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !mountedRef.current || startInProgressRef.current) {
      return;
    }

    if (file.type && !file.type.startsWith("image/")) {
      const message = "Pilih file gambar PNG atau JPEG.";
      setCameraError(message);
      setDebugError(`File QR: ${message}`);
      return;
    }

    startInProgressRef.current = true;
    scanHandledRef.current = false;
    setCameraState("checking");
    setCameraError(null);
    setAudioError(null);
    setLastDecodedText(`File: ${file.name}`);
    setDebugError(null);
    setScanResult(null);

    try {
      const scanner = await getScannerInstance();
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
      const decodedText = await scanner.scanFile(file, false);
      await handleQrCode(decodedText);
    } catch (error) {
      if (mountedRef.current) {
        const message =
          error instanceof Error
            ? error.message
            : "QR Code tidak dapat dibaca dari gambar.";
        setCameraError(`Gambar QR tidak terbaca: ${message}`);
        setDebugError(`scanFile (${file.name}): ${message}`);
        setCameraState("error");
      }
    } finally {
      startInProgressRef.current = false;
    }
  }

  function scanNextTruck() {
    setScanResult(null);
    setCameraError(null);
    setCameraState("idle");
    void startScanner();
  }

  const status = scanResult
    ? statusPresentation[scanResult.evaluation.status]
    : null;
  const documents = scanResult
    ? [
        { name: "KIM", date: scanResult.truck.kimExpiredAt },
        { name: "KEUR (KIR)", date: scanResult.truck.keurExpiredAt },
        { name: "STNK", date: scanResult.truck.stnkExpiredAt },
        ...(scanResult.truck.jenisMuatan === "LPG"
          ? [
              { name: "PSV", date: scanResult.truck.psvExpiredAt },
              { name: "Bejana Tekan", date: scanResult.truck.bejanaTekanExpiredAt },
            ]
          : []),
      ]
    : [];

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 text-slate-950 sm:px-5 sm:py-7">
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
              Integrated Terminal Manggis
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Scanner QR KIM
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Arahkan kamera ke QR Code kendaraan untuk memeriksa dokumen.
            </p>
          </div>
          <Link
            href="/trucks"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            <span className="hidden sm:inline">Data Truk</span>
          </Link>
        </header>

        <section className="order-2 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="relative min-h-[22rem] bg-slate-950 p-3 sm:min-h-[30rem] sm:p-5">
            <div
              id={scannerElementId}
              className="mx-auto w-full max-w-xl overflow-hidden rounded-xl"
            />
            {cameraState === "idle" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
                <Camera
                  aria-hidden="true"
                  className="mb-4 text-emerald-300"
                  size={44}
                />
                <p className="max-w-sm text-sm text-slate-200">
                  Izinkan akses kamera untuk mulai memindai. Gunakan koneksi
                  HTTPS atau localhost.
                </p>
                <button
                  type="button"
                  onClick={() => void startScanner()}
                  className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white transition hover:bg-emerald-500"
                >
                  <ScanLine aria-hidden="true" size={19} />
                  Aktifkan Kamera
                </button>
              </div>
            )}
            {(cameraState === "starting" || cameraState === "checking") && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 text-center text-white">
                <LoaderCircle
                  aria-hidden="true"
                  className="mb-3 animate-spin text-emerald-300"
                  size={36}
                />
                <p className="font-semibold">
                  {cameraState === "starting"
                    ? "Mengaktifkan kamera..."
                    : "Memeriksa status dokumen..."}
                </p>
              </div>
            )}
            {cameraState === "scanning" && (
              <p className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/80 px-4 py-2 text-center text-sm font-semibold text-white">
                Kamera aktif · Arahkan QR ke dalam bingkai
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <p className="text-xs text-slate-500">
              QR tidak terbaca? Uji dengan gambar PNG/JPEG.
            </p>
            <label
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 ${
                cameraState === "starting" || cameraState === "checking"
                  ? "pointer-events-none opacity-50"
                  : ""
              }`}
            >
              <Upload aria-hidden="true" size={16} />
              Upload Gambar QR
              <input
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                autoComplete="off"
                className="sr-only"
                disabled={
                  cameraState === "starting" || cameraState === "checking"
                }
                onChange={(event) => void handleQrImageFile(event)}
              />
            </label>
          </div>

          {cameraError && (
            <div
              role="alert"
              className="m-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <XCircle aria-hidden="true" className="mt-0.5 shrink-0" size={19} />
              <p>{cameraError}</p>
            </div>
          )}
          {audioError && (
            <p className="mx-4 mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {audioError}
            </p>
          )}
          {cameraState === "error" && (
            <div className="p-4 pt-0">
              <button
                type="button"
                onClick={scanNextTruck}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-800"
              >
                <RefreshCw aria-hidden="true" size={18} />
                Scan Mobil Berikutnya
              </button>
            </div>
          )}
          {(lastDecodedText || debugError) && (
            <div className="mx-4 mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <p className="font-bold uppercase tracking-wider text-slate-500">
                Debug QR
              </p>
              {lastDecodedText && (
                <div className="mt-2">
                  <p className="font-semibold">Hasil decode terakhir</p>
                  <pre className="mt-1 max-h-20 overflow-auto whitespace-pre-wrap break-all font-mono">
                    {lastDecodedText}
                  </pre>
                </div>
              )}
              {debugError && (
                <p className="mt-2 break-words font-medium text-rose-700">
                  {debugError}
                </p>
              )}
            </div>
          )}
        </section>

        {scanResult && status && (
          <section className="order-1 space-y-4">
            <div className={`rounded-2xl border-2 p-5 shadow-md sm:p-6 ${status.className}`}>
              <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-current/20 bg-black/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${
                    scanResult.evaluation.status === "VALID"
                      ? "bg-emerald-200"
                      : scanResult.evaluation.status === "WARNING_H10"
                        ? "bg-amber-700"
                        : "bg-rose-200"
                  }`}
                />
                {scanResult.evaluation.status.replaceAll("_", " ")}
              </span>
              <p className="text-2xl font-black leading-tight sm:text-3xl">
                {status.title}
              </p>
              {scanResult.evaluation.issues.length > 0 && (
                <ul className="mt-4 space-y-1 rounded-xl bg-black/10 p-4 text-sm font-semibold">
                  {scanResult.evaluation.issues.map((issue) => (
                    <li key={issue}>• {issue}</li>
                  ))}
                </ul>
              )}
              {cameraState === "result" && (
                <button
                  type="button"
                  onClick={scanNextTruck}
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 font-bold text-white transition hover:bg-slate-800"
                >
                  <RefreshCw aria-hidden="true" size={18} />
                  Scan Mobil Berikutnya
                </button>
              )}
            </div>

            {scanResult.truck.statusProsesKim === "DALAM_PROSES" && (
              <div className="rounded-2xl border-2 border-sky-300 bg-sky-100 p-5 text-sky-950">
                <h2 className="font-extrabold">
                  INFO: PERPANJANGAN KIM SEDANG DALAM PROSES
                </h2>
                {scanResult.truck.catatanProses && (
                  <p className="mt-2 text-sm">{scanResult.truck.catatanProses}</p>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-1 shrink-0 text-emerald-700"
                  size={22}
                />
                <div>
                  <h2 className="text-lg font-extrabold">
                    {scanResult.truck.noPolisi}
                  </h2>
                  <p className="text-sm font-semibold text-slate-700">
                    {scanResult.truck.namaPt}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {scanResult.truck.merkTahun} · {scanResult.truck.jenisMuatan} ·{" "}
                    {scanResult.truck.kapasitasTangki}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    No. KIM: {scanResult.truck.noKim}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h2 className="text-lg font-bold">Rincian Dokumen</h2>
              <div className="mt-3 space-y-2">
                {documents.map((document) => {
                  const expiry = document.date
                    ? evaluateDocumentExpiry(
                        document.date,
                        new Date(scanResult.checkedAt),
                      )
                    : null;
                  const docStatus = expiry?.status ?? "EXPIRED";

                  return (
                    <div
                      key={document.name}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3"
                    >
                      <div>
                        <p className="font-semibold">{document.name}</p>
                        <p className="text-sm text-slate-600">
                          Expired:{" "}
                          {document.date
                            ? formatIndonesianDate(document.date)
                            : "Belum terdaftar"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${documentStatusClass[docStatus]}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${
                            docStatus === "VALID"
                              ? "bg-emerald-500"
                              : docStatus === "WARNING_H10"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                          }`}
                        />
                        {document.date
                          ? documentStatusLabel[docStatus]
                          : "BELUM ADA"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-right text-xs text-slate-500">
                Dicek{" "}
                {new Intl.DateTimeFormat("id-ID", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Makassar",
                }).format(new Date(scanResult.checkedAt))}{" "}
                WITA
              </p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
