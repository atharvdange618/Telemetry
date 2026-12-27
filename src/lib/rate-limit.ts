export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits) {
      if (timestamps[timestamps.length - 1] <= cutoff) hits.delete(key);
    }
  }, windowMs).unref();

  return (key: string): boolean => {
    const now = Date.now();
    const fresh = (hits.get(key) ?? []).filter((timestamp) => timestamp > now - windowMs);
    if (fresh.length >= limit) return true;
    fresh.push(now);
    hits.set(key, fresh);
    return false;
  };
}
