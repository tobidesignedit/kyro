import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ||
    "https://kyro-one-bice.vercel.app";

  const routes = [
    "",
    "/pools",
    "/closed",
    "/rewards",
    "/tiers",
    "/governance",
    "/docs",
    "/trust",
    "/signin",
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route === "/pools" ? "hourly" : "weekly",
    priority: route === "" ? 1 : route === "/pools" ? 0.9 : 0.6,
  }));
}
