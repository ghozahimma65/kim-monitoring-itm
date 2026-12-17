"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogOut } from "lucide-react";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Sesi gagal diakhiri. Silakan coba kembali.");
      }
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Logout gagal.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void logout()}
        disabled={busy}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
        ) : (
          <LogOut aria-hidden="true" size={17} />
        )}
        Logout
      </button>
      {errorMessage && (
        <p
          role="alert"
          className="absolute right-0 top-full z-50 mt-1 w-56 rounded-lg border border-rose-200 bg-white px-3 py-2 text-right text-xs text-rose-700 shadow-md"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
