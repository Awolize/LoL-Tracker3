/**
 * Sitemap policy: which summoner profiles are worth listing, and how the child sitemaps are cut.
 *
 * History. The map first listed every summoner row: ~260k URLs, almost all of them match
 * participants the crawl inserts by itself, whose profile page is a near-duplicate of the next
 * one. It was then narrowed to profiles whose Refresh button had been pressed - the strongest
 * signal the site has - but that signal is rare, so the map sat nearly empty.
 *
 * It is now topped up: pressed profiles first, then everything else by how recently its row was
 * written, capped at `SITEMAP_MAX_SUMMONERS`. `updatedAt` is only the tail's ordering: the crawl
 * stamps it with the game's start time for participants and with the request time for lookups,
 * so it says "recently seen", not "somebody asked for this profile".
 *
 * The count (for the index) and the page slices share the filter and the cap, or the index would
 * advertise child sitemaps that the page handler answers with an empty `<urlset>`.
 */
import { and, count, desc, eq, isNull, not, sql } from "drizzle-orm";

import { db } from "~/db";
import { challengesConfig, summoner } from "~/db/schema";

/** Hard ceiling on profiles in the sitemap. */
export const SITEMAP_MAX_SUMMONERS = 20_000;

/** URLs per child sitemap - well under the 50,000-URL / 50 MB protocol cap. */
export const SITEMAP_PAGE_SIZE = 5_000;

/** Every summoner query in this module goes through this predicate. */
function listableSummoners() {
	return and(not(isNull(summoner.gameName)), not(isNull(summoner.tagLine)));
}

/**
 * The profile's most recent signal - a Refresh press if there is one, otherwise the row's last
 * write - for ordering. Kept as SQL because the ordering is server-side; the selected value is
 * derived in JS below, since raw SQL bypasses Drizzle's timestamp mapping and would come back as
 * a string.
 */
const lastSignalAt = sql`COALESCE(${summoner.manualRefreshAt}, ${summoner.updatedAt})`;

/** Pressed profiles sort ahead of the rest regardless of their timestamps. */
const wasPressed = sql<boolean>`(${summoner.manualRefreshAt} IS NOT NULL)`;

/** Profiles the sitemap lists - the capped count, not the raw number of rows. */
export async function countSitemapSummoners(): Promise<number> {
	const rows = await db
		.select({ total: count().mapWith(Number) })
		.from(summoner)
		.where(listableSummoners());
	return Math.min(rows[0]?.total ?? 0, SITEMAP_MAX_SUMMONERS);
}

export type SitemapSummoner = {
	region: string;
	gameName: string | null;
	tagLine: string | null;
	/** Refresh press time, else `updatedAt` - the age the sitemap ranks and dates by. */
	lastSignalAt: Date;
};

/**
 * One page of the capped list: pressed profiles first, then newest signal, newest first within
 * each group. `puuid` breaks the tie - rows written by the same match crawl share a timestamp,
 * and paginating a non-deterministic order would skip and repeat URLs across pages.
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
			manualRefreshAt: summoner.manualRefreshAt,
			updatedAt: summoner.updatedAt,
		})
		.from(summoner)
		.where(listableSummoners())
		.orderBy(desc(wasPressed), desc(lastSignalAt), desc(summoner.puuid))
		.limit(SITEMAP_PAGE_SIZE)
		.offset(offset);

	return rows.map(({ manualRefreshAt, updatedAt, ...row }) => ({
		...row,
		lastSignalAt: manualRefreshAt ?? updatedAt,
	}));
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
