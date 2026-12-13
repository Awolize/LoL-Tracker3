// sitemap.$page[.]xml.ts
import { createFileRoute } from "@tanstack/react-router";

import { getSiteOrigin, summonerHubUrl } from "~/server/seo/site-urls";
import { escapeXml, leaderboardChallengeIds, summonersForSitemapPage } from "~/server/seo/sitemap";

export const Route = createFileRoute("/api/sitemap/$page.xml")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const rawPage = params["page.xml"].replace(".xml", "");
				const page = Math.max(1, Math.floor(Number(rawPage)) || 1);
				const baseUrl = getSiteOrigin();

				// Page 1 also carries the static URLs and every challenge leaderboard; later pages
				// are summoners only.
				const [users, challengeIds] = await Promise.all([
					summonersForSitemapPage(page),
					page === 1 ? leaderboardChallengeIds() : Promise.resolve<number[]>([]),
				]);

				const staticUrls =
					page === 1
						? `
  <url>
    <loc>${baseUrl}</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/challenges</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`
						: "";

				const challengeUrls = challengeIds
					.map(
						(id) => `
  <url>
    <loc>${baseUrl}/challenge/${id}</loc>
    <changefreq>daily</changefreq>
    <priority>0.7</priority>
  </url>`,
					)
					.join("");

				const urls = users
					.map((u) => {
						const loc = summonerHubUrl(u.region, u.gameName!, u.tagLine!);
						return `
  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${u.lastSignalAt.toISOString().slice(0, 10)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
					})
					.join("");

				return new Response(
					`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${staticUrls}${challengeUrls}${urls}
</urlset>`,
					{
						headers: {
							"Content-Type": "text/xml; charset=utf-8",
							"Cache-Control": "public, max-age=3600",
						},
					},
				);
			},
		},
	},
});
