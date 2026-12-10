import { MeijoApp } from "@/components/MeijoApp";
import { buildWebsiteJsonLd } from "@/lib/seo";

export default function HomePage() {
  const jsonLd = buildWebsiteJsonLd();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <MeijoApp />
    </>
  );
}
