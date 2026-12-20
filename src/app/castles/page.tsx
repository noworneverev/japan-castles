import type { Metadata } from "next";
import Link from "next/link";
import { CASTLES, REGIONS } from "@/data/castles";
import {
  buildDirectoryJsonLd,
  getCanonicalUrl,
  GITHUB_REPO_URL,
  OG_IMAGE_URL,
} from "@/lib/seo";
import { serializeJsonLd } from "@/lib/security";
import { GitHubIcon } from "@/components/GitHubIcon";

export const metadata: Metadata = {
  title: "日本100名城・續100名城 200座完整總覽與印章位置",
  description:
    "依北海道至九州沖繩八大地方整理的日本100名城（#001–#100）與續日本100名城（#101–#200）完整名錄，涵蓋所有官方印章設置處、現存12天守、國寶5城與世界遺產城郭。",
  alternates: {
    canonical: getCanonicalUrl("/castles/"),
  },
  openGraph: {
    title: "日本100名城・續100名城 200座完整總覽｜名城手帖",
    description:
      "一覽全日本 200 座名城編號、都道府縣、印章設置處與開放時間，點擊即可查看詳情或開啟互動地圖。",
    url: getCanonicalUrl("/castles/"),
    images: [{ url: OG_IMAGE_URL, width: 1200, height: 630 }],
  },
};

export default function CastlesDirectoryPage() {
  const jsonLd = buildDirectoryJsonLd();

  return (
    <div className="washi-paper min-h-screen text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <header className="border-washi bg-washi-card/90 sticky top-0 z-20 border-b backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-ink hover:text-shuniku transition"
          >
            <span className="bg-shuniku flex h-7 w-7 items-center justify-center rounded-md font-editorial text-xs font-bold text-[#FBF9F3]">
              城
            </span>
            <span className="font-editorial text-base font-bold tracking-wider">
              名城手帖
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="在 GitHub 給顆星支持"
              aria-label="在 GitHub 給顆星支持"
              className="border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)]/60 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Star</span>
            </a>
            <Link
              href="/"
              className="bg-shuniku inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-[#FBF9F3] transition hover:bg-[var(--shuniku-dark)]"
            >
              開啟互動地圖
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <div className="border-washi border-b pb-6">
          <h1 className="font-editorial text-2xl font-bold sm:text-3xl">
            日本100名城・續100名城 完整總覽（全 200 座）
          </h1>
          <p className="text-ink-muted mt-2 max-w-3xl text-sm leading-relaxed">
            完整收錄日本城郭協會選定之日本100名城（NO.001–100）與續日本100名城（NO.101–200）。點擊任一座名城可查看官方印章設置處、開放時間、城外印章距離與交通導航。
          </p>

          <nav
            aria-label="區域快速導覽"
            className="mt-5 flex flex-wrap items-center gap-2"
          >
            {REGIONS.map((reg) => {
              const count = CASTLES.filter((c) => c.regionId === reg.id).length;
              return (
                <a
                  key={reg.id}
                  href={`#${reg.id}`}
                  className="border-washi bg-washi-card text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku rounded-full border px-3 py-1 text-xs font-medium transition"
                >
                  {reg.nameZh}（{count}）
                </a>
              );
            })}
          </nav>
        </div>

        {REGIONS.map((reg) => {
          const regionCastles = CASTLES.filter((c) => c.regionId === reg.id);
          return (
            <section key={reg.id} id={reg.id} className="scroll-mt-20 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-editorial text-xl font-bold">
                  {reg.nameZh}
                  <span className="text-ink-soft ml-2 font-tabular text-xs font-normal">
                    {regionCastles.length} 座
                  </span>
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {regionCastles.map((castle) => {
                  const primaryStamp = castle.stamps[0];
                  return (
                    <Link
                      key={castle.id}
                      href={`/castles/${castle.code}/`}
                      className="washi-surface border-washi hover:border-[var(--shuniku)]/50 group flex flex-col justify-between rounded-2xl border p-4 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-tabular text-[11px] font-semibold ${
                              castle.series === "100" ? "text-ink" : "text-aizome"
                            }`}
                          >
                            NO.{castle.code} ·{" "}
                            {castle.series === "100" ? "100名城" : "續100名城"}
                          </span>
                          <span className="text-ink-soft text-[11px]">
                            {castle.prefectureZh}
                          </span>
                        </div>

                        <h3 className="text-ink group-hover:text-shuniku mt-1.5 font-editorial text-lg font-bold transition">
                          {castle.nameZh}
                          {castle.nameJa !== castle.nameZh && (
                            <span className="text-ink-soft ml-1.5 text-xs font-normal">
                              {castle.nameJa}
                            </span>
                          )}
                        </h3>

                        {castle.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {castle.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="bg-washi-tint text-ink-muted rounded px-1.5 py-0.5 text-[10px]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {primaryStamp && (
                        <div className="border-washi text-ink-muted mt-3 border-t pt-2.5 text-[11.5px]">
                          <p className="truncate">
                            印章：{primaryStamp.nameZh}
                          </p>
                          <p className="text-ink-soft mt-0.5 font-tabular text-[10.5px]">
                            {primaryStamp.is24h
                              ? "24 小時開放"
                              : `${primaryStamp.openTime} – ${primaryStamp.closeTime}`}
                            {primaryStamp.isOffsite ? " · 城外設置" : ""}
                          </p>
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
