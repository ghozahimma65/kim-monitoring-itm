import { ShieldCheck, Truck } from "lucide-react";
import LoginForm from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 sm:py-12">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl md:grid-cols-2">
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-7 text-white sm:p-10">
          <span
            aria-hidden="true"
            className="absolute left-0 top-0 h-1.5 w-24 rounded-br-full bg-rose-600"
          />
          <div className="flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-sky-200">
            <Truck aria-hidden="true" size={28} />
          </div>
          <div className="mt-12">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-200">
              KIM IT MANGGIS
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight sm:text-4xl">
              Monitoring Kartu Izin Masuk
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
              Integrated Terminal Manggis
            </p>
          </div>
          <div className="mt-12 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-medium text-slate-300">
            <ShieldCheck aria-hidden="true" size={16} />
            Akses terbatas untuk administrator HSSE
          </div>
        </section>

        <section className="p-7 sm:p-10 md:p-12">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-800">
            Akses administrator
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
            Masuk ke sistem
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Masukkan akun administrator untuk melanjutkan.
          </p>
          <div className="mt-8">
            <LoginForm />
          </div>
        </section>
      </div>
    </main>
  );
}
