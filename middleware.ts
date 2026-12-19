import { NextRequest, NextResponse } from 'next/server';

/**
 * 管理API(/api/admin/*)の入口で必ずログインを確認する。
 * 画面側の AuthGuard だけでは、URLを直接呼ばれると顧客データが見えてしまうため(2026-12-20)。
 * - Authorization: Bearer <ログイン中のアクセストークン> を認証サーバーで検証する
 * - さらに ADMIN_EMAILS(カンマ区切り)に載っているアカウントだけを通す。未設定なら全て断る
 */
export const config = { matcher: '/api/admin/:path*' };

const deny = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function middleware(request: NextRequest) {
  const allowed = (process.env.ADMIN_EMAILS ?? '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const authorization = request.headers.get('authorization') ?? '';

  if (!/^Bearer \S+$/i.test(authorization)) return deny(401, 'ログインが必要です');
  if (allowed.length === 0 || !url || !key) return deny(503, '管理者の設定を確認してください');

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: authorization },
      cache: 'no-store',
    });
    if (!res.ok) return deny(401, 'ログインの有効期限が切れています。もう一度ログインしてください');
    const user = await res.json();
    const email = typeof user?.email === 'string' ? user.email.toLowerCase() : '';
    if (!allowed.includes(email)) return deny(403, 'このアカウントでは閲覧できません');
  } catch {
    return deny(503, 'ログインの確認に失敗しました。時間をおいてお試しください');
  }

  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
