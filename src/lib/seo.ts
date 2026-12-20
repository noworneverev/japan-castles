import { CASTLES } from "@/data/castles";
import type { Castle } from "@/types/castle";

const DEFAULT_SITE_URL = "https://noworneverev.github.io/japan-castles";

export const GITHUB_REPO_URL = "https://github.com/noworneverev/japan-castles";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL
).replace(/\/+$/, "");

export const SITE_NAME = "名城手帖";
export const SITE_NAME_EN = "Meijō Techō";
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

export function getCanonicalUrl(pathname = "/"): string {
  const clean = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (clean === "/") return `${SITE_URL}/`;
  return `${SITE_URL}${clean.endsWith("/") ? clean : `${clean}/`}`;
}

export function buildWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: `${SITE_NAME}｜日本100名城・續100名城地圖`,
        alternateName: [SITE_NAME, SITE_NAME_EN, "日本百名城地圖", "日本100名城マップ"],
        url: `${SITE_URL}/`,
        inLanguage: ["zh-Hant", "zh-Hans", "ja", "ko", "en"],
        description:
          "收錄日本100名城與續日本100名城共 200 座名城的互動地圖、官方印章設置處、即時日本開館狀態、登城打卡手帖與城友排行。",
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: SITE_NAME,
        alternateName: SITE_NAME_EN,
        url: `${SITE_URL}/`,
        image: OG_IMAGE_URL,
        applicationCategory: "TravelApplication",
        operatingSystem: "Web, iOS, Android",
        browserRequirements: "Requires JavaScript and WebGL",
        codeRepository: GITHUB_REPO_URL,
        sameAs: [GITHUB_REPO_URL],
        inLanguage: ["zh-Hant", "zh-Hans", "ja", "ko", "en"],
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "JPY",
        },
        featureList: [
          "日本100名城與續100名城共 200 座互動地圖",
          "官方印章設置處與 37 座城外印章雙座標導覽",
          "即時日本標準時間（JST）開館與休館狀態判讀",
          "登城打卡、翻拍實體印章、旅拍上傳與 Google 跨裝置即時同步",
          "城友動態牆、多指標登城排行榜與離線 PWA 支援",
        ],
      },
    ],
  };
}

export function buildDirectoryJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "日本100名城・續100名城 200座完整總覽與印章指南｜名城手帖",
    url: getCanonicalUrl("/castles/"),
    description:
      "依北海道至九州沖繩八大地方整理的日本100名城（#001–#100）與續日本100名城（#101–#200）完整名錄與印章設置位置。",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: CASTLES.length,
      itemListElement: CASTLES.map((c, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `NO.${c.code} ${c.nameZh}（${c.nameJa}）`,
        url: getCanonicalUrl(`/castles/${c.code}/`),
      })),
    },
  };
}

export function buildCastleJsonLd(castle: Castle) {
  const pageUrl = getCanonicalUrl(`/castles/${castle.code}/`);
  const primaryStamp = castle.stamps[0];
  const altNames = [
    castle.nameJa,
    castle.nameEn,
    castle.nameKo,
    castle.alias,
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LandmarksOrHistoricalBuildings",
        "@id": `${pageUrl}#castle`,
        name: `${castle.nameZh}（${castle.nameJa}）`,
        alternateName: altNames,
        description: `${castle.summaryZh}${
          primaryStamp
            ? ` 印章設置處：${primaryStamp.nameZh}（${primaryStamp.nameJa}）。`
            : ""
        }`,
        url: pageUrl,
        image: castle.imageUrl || OG_IMAGE_URL,
        sameAs: castle.wikiUrlJa ? [castle.wikiUrlJa] : undefined,
        geo: {
          "@type": "GeoCoordinates",
          latitude: castle.lat,
          longitude: castle.lng,
        },
        address: {
          "@type": "PostalAddress",
          addressCountry: "JP",
          addressRegion: castle.prefectureJa,
          addressLocality: castle.cityJa,
        },
        isAccessibleForFree: primaryStamp ? !primaryStamp.admissionRequired : undefined,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: SITE_NAME,
            item: getCanonicalUrl("/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "200名城總覽",
            item: getCanonicalUrl("/castles/"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `NO.${castle.code} ${castle.nameZh}`,
            item: pageUrl,
          },
        ],
      },
    ],
  };
}
