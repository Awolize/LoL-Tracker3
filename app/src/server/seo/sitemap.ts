/**
 * Sitemap policy: which summoner profiles are worth listing, and how the child sitemaps are cut.
 *
 * A sitemap that listed every summoner row came to ~260k URLs, almost all of them match
 * participants the crawl inserts by itself, whose profile page is a near-duplicate of the next
 * one. Activity was no better a filter: `updatedAt` is written by the crawl too (with the game's
 * start time), so a recency window still resolved to "played a match", which is most accounts.
 *
 * The one deliberate signal the site has is the profile's Refresh button, which goes through
 * `fullUpdateSummoner` and stamps `Summoner.manualRefreshAt`. This map lists those profiles,
 * newest press first, capped at `SITEMAP_MAX_SUMMONERS` so it cannot quietly grow back to the
 * whole table.
 *
 * The count (for the index) and the page slices share the filter and the cap, or the index would
 * advertise child sitemaps that the page handler answers with an empty `<urlset>`.
 */
import { and, count, desc, eq, isNull, not } from "drizzle-orm";

import { db } from "~/db";
import { challengesConfig, summoner } from "~/db/schema";

/** Hard ceiling on profiles in the sitemap. Newest refresh first. */
export const SITEMAP_MAX_SUMMONERS = 20_000;

/** URLs per child sitemap - well under the 50,000-URL / 50 MB protocol cap. */
export const SITEMAP_PAGE_SIZE = 5_000;

/** Every summoner query in this module goes through this predicate. */
function manuallyRefreshedSummoners() {
	return and(
		not(isNull(summoner.gameName)),
		not(isNull(summoner.tagLine)),
		not(isNull(summoner.manualRefreshAt)),
	);
}

/** Profiles the sitemap lists - the capped count, not the raw number of presses. */
export async function countSitemapSummoners(): Promise<number> {
	const rows = await db
		.select({ total: count().mapWith(Number) })
		.from(summoner)
		.where(manuallyRefreshedSummoners());
	return Math.min(rows[0]?.total ?? 0, SITEMAP_MAX_SUMMONERS);
}

export type SitemapSummoner = {
	region: string;
	gameName: string | null;
	tagLine: string | null;
	/** When a visitor last pressed Refresh - the age the sitemap ranks and dates by. */
	refreshedAt: Date;
};

/**
 * One page of the capped list, newest refresh first. `puuid` breaks the tie: rows refreshed in
 * the same millisecond are possible, and paginating a non-deterministic order would skip and
 * repeat URLs across pages.
 */
export async function summonersForSitemapPage(page: number): Promise<SitemapSummoner[]> {
	const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
	const offset = (safePage - 1) * SITEMAP_PAGE_SIZE;

	// The cap is authoritative even if a crawler asks for a page the index does not advertise.
	if (offset >= SITEMAP_MAX_SUMMONERS) return [];

	const rows = await db
		.select({
			region: summoner.region,
			gameName: summoner.gameName,
			tagLine: summoner.tagLine,
			refreshedAt: summoner.manualRefreshAt,
		})
		.from(summoner)
		.where(manuallyRefreshedSummoners())
		.orderBy(desc(summoner.manualRefreshAt), desc(summoner.puuid))
		.limit(SITEMAP_PAGE_SIZE)
		.offset(offset);

	// `refreshedAt` is NOT NULL per the predicate above; the select type cannot know that.
	return rows.map((row) => ({ ...row, refreshedAt: row.refreshedAt! }));
}

/** Challenge ids with a public leaderboard - the only challenge pages worth listing. */
export async function leaderboardChallengeIds(): Promise<number[]> {
	const rows = await db
		.select({ id: challengesConfig.id })
		.from(challengesConfig)
		.where(eq(challengesConfig.leaderboard, true))
		.orderBy(challengesConfig.id);
	return rows.map((row) => row.id);
}

export function escapeXml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
