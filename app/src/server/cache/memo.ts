/**
 * Tiny in-process TTL + LRU memo.
 *
 * The profile hub renders the same summoner over and over (crawlers, open tabs, repeat
 * visits) and every render re-ran the same aggregates. The process is a single container,
 * so an in-memory cache is enough and avoids serialising Date objects through Redis.
 */
const store = new Map<string, { value: unknown; expires: number }>();

/** How long a memoized aggregate may be served before it is recomputed. */
export const MEMO_TTL_VOLATILE_MS = 60_000;
/** Expensive aggregates that only change on an explicit profile refresh. */
export const MEMO_TTL_STABLE_MS = 300_000;

/** Entry cap for the LRU; oldest key is dropped past this. */
export const MEMO_MAX_ENTRIES = 1000;

export async function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
	const now = Date.now();
	const hit = store.get(key);
	if (hit && hit.expires > now) {
		// refresh LRU position
		store.delete(key);
		store.set(key, hit);
		return hit.value as T;
	}

	const value = await fn();
	store.set(key, { value, expires: now + ttlMs });
	if (store.size > MEMO_MAX_ENTRIES) {
		const oldest = store.keys().next().value;
		if (oldest !== undefined) store.delete(oldest);
	}
	return value;
}
