import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CASTLES, getCastlesNearby } from "@/data/castles";
import {
  buildGoogleMapsDirectionUrl,
  formatDistance,
} from "@/lib/jstHours";
import {
  buildCastleJsonLd,
  getCanonicalUrl,
  GITHUB_REPO_URL,
  OG_IMAGE_URL,
} from "@/lib/seo";
import { serializeJsonLd } from "@/lib/security";
import { GitHubIcon } from "@/components/GitHubIcon";

export const dynamicParams = false;

export function generateStaticParams() {
  return CASTLES.map((c) => ({ code: c.code }));
}

function findCastleByCode(code: string) {
  return CASTLES.find((c) => c.code === code) || null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const castle = findCastleByCode(code);
  if (!castle) {
    return { title: "找不到名城" };
  }

  const seriesLabel = castle.series === "100" ? "日本100名城" : "續日本100名城";
  const primaryStamp = castle.stamps[0];
  const stampSnippet = primaryStamp
    ? `印章設置處：${primaryStamp.nameZh}（${primaryStamp.nameJa}），${
        primaryStamp.is24h
          ? "24 小時開放"
          : `參考時間 ${primaryStamp.openTime}–${primaryStamp.closeTime}`
      }。`
    : "";

  const title = `NO.${castle.code} ${castle.nameZh}（${castle.nameJa}）｜${seriesLabel}印章位置與交通指南`;
  const description = `${castle.prefectureZh}${castle.cityZh}・${seriesLabel} NO.${castle.code} ${castle.nameZh}。${stampSnippet}${castle.summaryZh}`.slice(
    0,
    158
  );
  const canonical = getCanonicalUrl(`/castles/${castle.code}/`);
  const ogImg = castle.imageUrl || OG_IMAGE_URL;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title: `${title}｜名城手帖`,
      description,
      url: canonical,
      images: [
        {
          url: ogImg,
          alt: `${castle.nameZh}（${castle.nameJa}）`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title}｜名城手帖`,
      description,
      images: [ogImg],
    },
    keywords: [
      castle.nameZh,
      castle.nameJa,
      `${castle.nameZh} 印章`,
      `${castle.nameZh} 百名城`,
      `${castle.nameJa} スタンプ`,
      castle.nameEn || "",
      castle.prefectureZh,
      seriesLabel,
      "名城手帖",
    ].filter(Boolean),
  };
}

const DIFFICULTY_TEXT: Record<1 | 2 | 3, string> = {
  1: "輕鬆平地（平城／公園步道）",
  2: "微坡散策（階梯或丘陵坂道）",
  3: "山城步道（建議防滑健行鞋）",
};

export default async function CastleGuidePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const castle = findCastleByCode(code);
  if (!castle) notFound();

  const jsonLd = buildCastleJsonLd(castle);
  const seriesLabel = castle.series === "100" ? "日本100名城" : "續日本100名城";
  const nearby = getCastlesNearby(castle, 4);
  const prevCastle = CASTLES.find((c) => c.id === castle.id - 1) || null;
  const nextCastle = CASTLES.find((c) => c.id === castle.id + 1) || null;

  return (
    <div className="washi-paper min-h-screen text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      {/* Sticky Minimal Top Bar */}
      <header className="border-washi bg-washi-card/90 sticky top-0 z-20 border-b backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 text-xs">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-ink hover:text-shuniku transition"
            >
              <span className="bg-shuniku flex h-6 w-6 items-center justify-center rounded-md font-editorial text-[11px] font-bold text-[#FBF9F3]">
                城
              </span>
              <span className="font-editorial text-sm font-bold tracking-wider">
                名城手帖
              </span>
            </Link>
            <span className="text-ink-soft">/</span>
            <Link
              href="/castles/"
              className="text-ink-muted hover:text-ink transition"
            >
              200名城總覽
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="GitHub"
              aria-label="GitHub"
              className="border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)]/60 inline-flex h-8 w-8 items-center justify-center rounded-full border transition"
            >
              <GitHubIcon className="h-4 w-4" />
            </a>
            <Link
              href={`/?castle=${castle.id}`}
              className="bg-shuniku inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#FBF9F3] transition hover:bg-[var(--shuniku-dark)]"
            >
              在地圖開啟並打卡
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <article className="space-y-8">
          {/* Hero Photo & Title */}
          <div className="space-y-5">
            {castle.imageUrl && (
              <div className="border-washi bg-washi-tint overflow-hidden rounded-2xl border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={castle.imageUrl}
                  alt={`${castle.nameZh}（${castle.nameJa}）`}
                  referrerPolicy="no-referrer"
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>
            )}

            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-ink-soft font-tabular text-xs font-semibold tracking-wider">
                  NO.{castle.code} · {seriesLabel} · {castle.prefectureZh}{" "}
                  {castle.cityZh}
                  {castle.oldProvince ? ` · ${castle.oldProvince}` : ""}
                </p>
                <h1 className="text-ink mt-1.5 font-editorial text-3xl font-bold sm:text-4xl">
                  {castle.nameZh}
                </h1>
                <p className="text-ink-muted mt-1 text-sm">
                  {castle.nameJa}（{castle.kana}）
                  {castle.nameEn ? ` · ${castle.nameEn}` : ""}
                  {castle.alias &&
                  castle.alias !== castle.nameZh &&
                  castle.alias !== castle.nameJa
                    ? ` · 別名 ${castle.alias}`
                    : ""}
                </p>
                {castle.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {castle.tags.map((tag) => (
                      <span
                        key={tag}
                        className="border-washi bg-washi-card text-ink-muted rounded-md border px-2 py-0.5 text-xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <Link
                href={`/?castle=${castle.id}`}
                className="bg-shuniku inline-flex shrink-0 items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold text-[#FBF9F3] transition hover:bg-[var(--shuniku-dark)]"
              >
                在地圖中查看與打卡
              </Link>
            </div>
          </div>

          {/* Official Stamp Locations */}
          <section className="washi-surface border-washi space-y-4 rounded-2xl border p-5 sm:p-6">
            <h2 className="font-editorial text-lg font-bold">
              印章設置處（スタンプ設置場所）
            </h2>

            <div className="divide-y divide-[var(--washi-line)]">
              {castle.stamps.map((spot, idx) => (
                <div key={spot.id} className="space-y-2.5 py-4 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="text-shuniku mr-2 text-xs font-semibold">
                        {idx === 0 ? "主要地點" : `替代地點 ${idx}`}
                      </span>
                      <span className="text-ink text-base font-semibold">
                        {spot.nameZh}
                      </span>
                    </div>
                    <span className="text-ink-soft font-tabular text-xs">
                      {spot.lat.toFixed(5)}, {spot.lng.toFixed(5)}
                    </span>
                  </div>

                  {spot.nameJa !== spot.nameZh && (
                    <p className="text-ink-soft text-xs">{spot.nameJa}</p>
                  )}

                  <div className="text-ink-muted space-y-1 text-sm">
                    {spot.isOffsite && (
                      <p className="font-medium text-[var(--kuchiba)]">
                        城外設置：距離城跡約{" "}
                        {formatDistance(spot.distanceFromCastleM)}
                      </p>
                    )}
                    <p>
                      開放時間：
                      {spot.is24h
                        ? "24 小時開放"
                        : `${spot.openTime} – ${spot.closeTime}`}
                      <span className="mx-2 opacity-50">·</span>
                      {spot.admissionRequired ? "可能需購票入場" : "免費區域"}
                    </p>
                    <p className="text-ink-soft text-xs">
                      休館與備註：{spot.closedNoteZh}
                    </p>
                    {spot.winterNoteZh && (
                      <p className="text-xs text-[var(--kuchiba)]">
                        冬季提醒：{spot.winterNoteZh}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {spot.isOffsite ? (
                      <>
                        <a
                          href={buildGoogleMapsDirectionUrl(spot.lat, spot.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-[var(--sumi-ink)] px-3.5 py-2 text-xs font-medium text-[var(--washi-card)] transition hover:opacity-90"
                        >
                          印章處導航
                        </a>
                        <a
                          href={buildGoogleMapsDirectionUrl(castle.lat, castle.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="border-washi-strong text-ink hover:bg-[var(--washi-tint)] rounded-lg border px-3.5 py-2 text-xs font-medium transition"
                        >
                          城跡導航
                        </a>
                      </>
                    ) : (
                      <a
                        href={buildGoogleMapsDirectionUrl(spot.lat, spot.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-[var(--sumi-ink)] px-3.5 py-2 text-xs font-medium text-[var(--washi-card)] transition hover:opacity-90"
                      >
                        Google 地圖導航
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-washi text-ink-soft flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
              <span>印章設置處與開放時間僅供參考，如遇現場搬遷或公休調整歡迎協助更新。</span>
              <a
                href={`${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(
                  `[Data] NO.${castle.code} ${castle.nameZh} (${castle.nameJa}) 印章資訊異動`
                )}&body=${encodeURIComponent(
                  `### 城池資訊\n- 編號：NO.${castle.code} ${castle.nameZh} (${castle.nameJa})\n- 目前收錄印章點：${castle.stamps[0]?.nameJa || ""}\n\n### 現場實際變動\n`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink-muted hover:text-shuniku font-medium underline underline-offset-2 transition"
              >
                回報現場異動 →
              </a>
            </div>
          </section>

          {/* Castle Overview & Specs */}
          <section className="washi-surface border-washi space-y-4 rounded-2xl border p-5 sm:p-6">
            <h2 className="font-editorial text-lg font-bold">城郭簡介與基本資料</h2>
            <p className="text-ink-body text-sm leading-[1.85]">
              {castle.summaryZh}
            </p>
            {castle.summaryJa && (
              <p className="text-ink-muted text-xs leading-relaxed">
                {castle.summaryJa}
              </p>
            )}
            {castle.summaryEn && (
              <p className="text-ink-soft text-xs leading-relaxed">
                {castle.summaryEn}
              </p>
            )}

            <dl className="divide-y divide-[var(--washi-line)] border-y border-[var(--washi-line)] text-sm">
              <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                <dt className="text-ink-soft">城郭構造</dt>
                <dd className="font-medium">
                  {castle.structureDetail || castle.castleType}
                </dd>
              </div>
              <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                <dt className="text-ink-soft">步行難度</dt>
                <dd className="font-medium">
                  {DIFFICULTY_TEXT[castle.difficulty]}
                </dd>
              </div>
              {castle.builtYear && (
                <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                  <dt className="text-ink-soft">築城年代</dt>
                  <dd className="font-medium">{castle.builtYear}</dd>
                </div>
              )}
              {castle.lords && (
                <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                  <dt className="text-ink-soft">主要城主</dt>
                  <dd className="font-medium">{castle.lords}</dd>
                </div>
              )}
              {castle.remains && (
                <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                  <dt className="text-ink-soft">主要遺構</dt>
                  <dd className="font-medium">{castle.remains}</dd>
                </div>
              )}
              <div className="grid grid-cols-[96px_1fr] gap-3 py-2.5">
                <dt className="text-ink-soft">地理位置</dt>
                <dd className="font-tabular font-medium">
                  {castle.prefectureJa} {castle.cityJa}（{castle.lat.toFixed(5)}
                  °N, {castle.lng.toFixed(5)}°E）
                </dd>
              </div>
            </dl>

            <a
              href={castle.wikiUrlJa}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink-muted hover:text-ink inline-block text-xs underline underline-offset-4 transition"
            >
              Wikipedia（日文條目）
            </a>
          </section>

          {/* Nearby Castles (Internal SEO Graph) */}
          <section className="space-y-3">
            <h2 className="font-editorial text-lg font-bold">鄰近名城</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {nearby.map(({ castle: near, distanceKm }) => (
                <Link
                  key={near.id}
                  href={`/castles/${near.code}/`}
                  className="washi-surface border-washi hover:border-[var(--shuniku)]/50 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition"
                >
                  <div className="min-w-0">
                    <p className="text-ink truncate font-editorial text-base font-bold">
                      <span className="text-ink-soft mr-2 font-tabular text-xs font-normal">
                        NO.{near.code}
                      </span>
                      {near.nameZh}
                    </p>
                    <p className="text-ink-muted mt-0.5 text-xs">
                      {near.prefectureZh} · {near.castleType}
                    </p>
                  </div>
                  <span className="text-ink-soft shrink-0 font-tabular text-xs">
                    {distanceKm.toFixed(0)} km
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Prev / Next Castle Navigation */}
          <nav
            aria-label="上下座名城"
            className="border-washi flex items-center justify-between gap-4 border-t pt-6 text-xs"
          >
            {prevCastle ? (
              <Link
                href={`/castles/${prevCastle.code}/`}
                className="text-ink-muted hover:text-shuniku transition"
              >
                ← NO.{prevCastle.code} {prevCastle.nameZh}
              </Link>
            ) : (
              <span />
            )}

            <Link
              href="/castles/"
              className="text-ink-soft hover:text-ink transition"
            >
              全部 200 座
            </Link>

            {nextCastle ? (
              <Link
                href={`/castles/${nextCastle.code}/`}
                className="text-ink-muted hover:text-shuniku transition"
              >
                NO.{nextCastle.code} {nextCastle.nameZh} →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </article>
      </main>
    </div>
  );
}
