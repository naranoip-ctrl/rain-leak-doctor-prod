/**
 * 公開APIの回数制限(サーバー1台・1プロセス前提のメモリ内集計。再起動でリセットされる)
 */
const hits = new Map<string, number[]>();

/** 直近 windowMs の回数が max 未満なら記録して true、上限なら false */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, list] of hits) if (list[list.length - 1] < now - 86_400_000) hits.delete(k);
  }
  const recent = (hits.get(key) || []).filter((t) => t > now - windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

/** Caddy が付け直す X-Forwarded-For の末尾(=実際の接続元)を使う */
export function clientIp(request: Request): string {
  return (request.headers.get('x-forwarded-for') || 'unknown').split(',').pop()!.trim();
}

export const HOUR = 3_600_000;
export const TOO_MANY = '短い時間に続けて送信されたため、受付を一時停止しています。しばらく時間をおいて、もう一度お試しください。';
