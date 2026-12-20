import type { Metadata, Viewport } from "next";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { OG_IMAGE_URL, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;

const photoApiOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_PHOTO_API_URL?.trim() || "";
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      return parsed.origin;
    }
  } catch {
    // Ignore malformed env var
  }
  return "";
})();

// Strict Content Security Policy compatible with Next.js static export,
// MapLibre WebGL workers, GSI/OpenFreeMap tiles, Wikimedia photos, Firebase Auth/Firestore,
// and exact-origin Cloudflare D1 photo Worker (when configured).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org https://cyberjapandata.gsi.go.jp https://*.openfreemap.org https://*.googleusercontent.com${photoApiOrigin ? ` ${photoApiOrigin}` : ""}`,
  `connect-src 'self' blob: https://cyberjapandata.gsi.go.jp https://*.openfreemap.org https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://upload.wikimedia.org https://thumb.wikimedia.org https://accounts.google.com${photoApiOrigin ? ` ${photoApiOrigin}` : ""}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com/recaptcha/ https://recaptcha.google.com/",
].join("; ");

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: {
    default: "名城手帖｜日本100名城・續100名城地圖與印章指南",
    template: "%s｜名城手帖",
  },
  description:
    "收錄日本100名城與續日本100名城共 200 座名城的互動地圖、官方印章設置處、城外雙座標、即時日本開館狀態、登城打卡手帖與城友排行，支援繁中、簡中、日、韓、英五語系與離線 PWA。",
  applicationName: SITE_NAME,
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  manifest: `${basePath}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: `${basePath}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
      { url: `${basePath}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: `${basePath}/icons/apple-touch-icon.png`, sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "名城手帖｜日本100名城・續100名城地圖與印章指南",
    description:
      "日本 200 名城互動地圖、印章設置處、即時日本開館狀態、登城打卡手帖與城友排行。",
    url: `${SITE_URL}/`,
    locale: "zh_TW",
    alternateLocale: ["zh_CN", "ja_JP", "ko_KR", "en_US"],
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: "名城手帖｜日本100名城・續100名城地圖與印章指南",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "名城手帖｜日本100名城・續100名城地圖與印章指南",
    description:
      "日本 200 名城互動地圖、印章設置處、即時日本開館狀態與登城手帖。",
    images: [OG_IMAGE_URL],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  ...(googleVerification
    ? { verification: { google: googleVerification } }
    : {}),
  keywords: [
    "日本100名城",
    "續日本100名城",
    "百名城印章",
    "日本100名城印章位置",
    "日本100名城スタンプ",
    "続日本100名城",
    "日本城堡地圖",
    "名城手帖",
    "現存12天守",
    "國寶5城",
    "Japan 100 Famous Castles",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F2E8" },
    { media: "(prefers-color-scheme: dark)", color: "#151411" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <head>
        <meta
          httpEquiv="Content-Security-Policy"
          content={CONTENT_SECURITY_POLICY}
        />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('meijo_theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;600;700&family=Shippori+Mincho:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-washi-base text-ink antialiased selection:bg-[var(--shuniku)]/20">
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
