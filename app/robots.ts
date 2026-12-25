import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://www.footballkiller.com/sitemap.xml",
    host: "https://www.footballkiller.com",
  };
}
