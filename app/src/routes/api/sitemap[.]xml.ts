// /api/sitemap.xml
import { createFileRoute } from "@tanstack/react-router";

import { getSiteOrigin } from "~/server/seo/site-urls";
import { countSitemapSummoners, SITEMAP_PAGE_SIZE } from "~/server/seo/sitemap";

export const Route = createFileRoute("/api/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				const base = getSiteOrigin();

				// At least one child sitemap always exists: page 1 carries the static URLs even
				// when no profile has been refreshed yet.
				const active = await countSitemapSummoners();
				const totalPages = Math.max(1, Math.ceil(active / SITEMAP_PAGE_SIZE));

				const sitemaps = Array.from(
					{ length: totalPages },
					(_, i) => `
  <sitemap>
    <loc>${base}/api/sitemap/${i + 1}.xml</loc>
  </sitemap>`,
				).join("");

				const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${sitemaps}
</sitemapindex>`;

				return new Response(xml, {
					headers: {
						"Content-Type": "text/xml; charset=utf-8",
						"Cache-Control": "public, max-age=3600",
					},
				});
			},
		},
	},
});
