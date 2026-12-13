import { regionToDisplay } from "~/features/shared/champs";

const DEFAULT_ORIGIN = "https://lol.awot.dev";

/** Public site origin (no trailing slash). Override with `PUBLIC_SITE_URL` in production. */
export function getSiteOrigin(): string {
	const raw = process.env.PUBLIC_SITE_URL ?? process.env.SITE_URL ?? DEFAULT_ORIGIN;
	try {
		return new URL(raw.startsWith("http") ? raw : `https://${raw}`).origin;
	} catch {
		return DEFAULT_ORIGIN;
	}
}

/** Hostname for IndexNow payloads (must match URLs in `urlList`). */
export function getSiteHostname(): string {
	try {
		return new URL(getSiteOrigin()).hostname;
	} catch {
		return "lol.awot.dev";
	}
}

/**
 * Canonical summoner hub URL (`/{displayRegion}/{encodedGame}-{encodedTag}`).
 *
 * The one path rule for a summoner profile: the sitemap and the IndexNow payloads both go
 * through it, so a change to the encoding cannot leave one of them pointing at a 404.
 */
export function summonerHubUrl(regionShard: string, gameName: string, tagLine: string): string {
	const displayRegion = regionToDisplay(regionShard);
	const userSegment = `${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine)}`;
	return `${getSiteOrigin()}/${displayRegion}/${userSegment}`;
}

/** Canonical summoner HTML URLs - the hub plus its sub-routes. */
export function summonerSeoUrls(regionShard: string, gameName: string, tagLine: string): string[] {
	const base = summonerHubUrl(regionShard, gameName, tagLine);
	return [base, `${base}/mastery`, `${base}/matches`, `${base}/challenge`];
}

export function challengeLeaderboardUrl(challengeId: number | string): string {
	return `${getSiteOrigin()}/challenge/${challengeId}`;
}
