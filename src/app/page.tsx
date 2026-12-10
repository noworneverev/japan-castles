import { MeijoApp } from "@/components/MeijoApp";
import { buildWebsiteJsonLd } from "@/lib/seo";
import { serializeJsonLd } from "@/lib/security";

export default function HomePage() {
  const jsonLd = buildWebsiteJsonLd();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <MeijoApp />
    </>
  );
}
