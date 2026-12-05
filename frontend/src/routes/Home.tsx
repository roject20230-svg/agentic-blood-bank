import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { dict, dirOf, type Lang } from "../lib/i18n";

export default function Home() {
  const lang = (useParams().lang === "ar" ? "ar" : "en") as Lang;
  const t = dict[lang];
  const other: Lang = lang === "ar" ? "en" : "ar";
  const health = useQuery({ queryKey: ["health"], queryFn: () => api<{ database: string }>("/health/") });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
  }, [lang]);

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-white px-8 py-4">
        <span className="text-xl font-extrabold text-brand">{t.brand}</span>
        <Link to={`/${other}`} className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
          {t.switchLang}
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-8 py-20">
        <h1 className="max-w-xl text-5xl font-extrabold leading-tight">{t.heroTitle}</h1>
        <p className="mt-4 max-w-xl text-lg text-muted">{t.heroText}</p>
        <div className="mt-8 flex gap-3">
          <button className="rounded-[var(--radius-sm)] bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-deep">
            {t.becomeDonor}
          </button>
          <button className="rounded-[var(--radius-sm)] border border-brand px-5 py-3 font-semibold text-brand">
            {t.whereToDonate}
          </button>
        </div>
        <p className="mt-12 text-sm text-muted">
          {t.apiStatus}: {health.isLoading ? "…" : health.isError ? "offline" : health.data?.database}
        </p>
      </main>
    </div>
  );
}
