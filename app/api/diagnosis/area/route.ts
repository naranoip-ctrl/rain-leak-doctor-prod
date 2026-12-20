/**
 * app/api/diagnosis/area/route.ts
 * 診断を頼んだ後に、地域(都道府県・市区町村)を任意で受け取る。
 * 受付の番号と4桁の合言葉の両方が合う、24時間以内の受付だけに書く
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { allow, clientIp, HOUR, TOO_MANY } from '@/lib/rate-limit';

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: NextRequest) {
  if (!allow(`area:${clientIp(request)}`, 20, HOUR)) return reply({ error: TOO_MANY }, 429);
  const body = await request.json().catch(() => null);
  const { sessionId, secretCode, prefecture, city } = body || {};
  if (
    typeof sessionId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sessionId)
    || typeof secretCode !== 'string' || !/^\d{4}$/.test(secretCode)
    || typeof prefecture !== 'string' || !/^.{2,3}[都道府県]$/.test(prefecture)
    || typeof city !== 'string' || city.length > 30
  ) return reply({ error: '入力が正しくありません' }, 400);

  const supabase = getSupabaseAdmin();
  const { data: row, error } = await supabase.from('diagnosis_sessions').select('intake')
    .eq('id', sessionId).eq('secret_code', secretCode).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) {
    console.error('[地域] 読み込みに失敗:', error.message);
    return reply({ error: '保存できませんでした' }, 500);
  }
  if (!row) return reply({ error: '受付が見つかりません' }, 404);
  const { data: saved, error: saveError } = await supabase.from('diagnosis_sessions')
    .update({ intake: { ...(row.intake || {}), prefecture, city: city.trim() || null } }).eq('id', sessionId).select('id');
  if (saveError || !saved?.length) {
    console.error('[地域] 保存に失敗:', saveError?.message);
    return reply({ error: '保存できませんでした' }, 500);
  }
  return reply({ success: true });
}
