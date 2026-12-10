import type { MetadataRoute } from "next";
import { CASTLES } from "@/data/castles";
import { getCanonicalUrl } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const castleEntries: MetadataRoute.Sitemap = CASTLES.map((castle) => ({
    url: getCanonicalUrl(`/castles/${castle.code}/`),
    lastModified,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  return [
    {
      url: getCanonicalUrl("/"),
      lastModified,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: getCanonicalUrl("/castles/"),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...castleEntries,
  ];
}
