/**
 * app/api/admin/inbox/route.ts
 * 受付一覧: 3サイト(雨漏り・退去修繕・見積チェック)の診断の内容・連絡先・写真・PDFをまとめて返す。
 * ログイン確認は middleware.ts。3サイトは同じデータベースを使っている。
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';

// 一度に読み込む上限。届いたら画面に知らせる(古い受付が黙って見えなくなるのを防ぐ)
const LIMIT = 1000;
const STATUSES = ['未対応', '連絡済み', '対応中', '成約', '失注'];
const STORED = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/?#]+)\/([^?#]+)/;
// 受付で使う保存先だけ。ほかの保存先のURLは開けるようにしない
const BUCKETS = { amamori: ['images', 'pdfs'], rescue48: ['rescue48'], mitsumori: ['estimate-images'] };
const FILE_COLUMNS = { amamori: ['image_urls', 'pdf_url'], rescue48: ['photos', 'estimate_photos'], mitsumori: ['image_urls', 'pdf_urls'] };
type Site = keyof typeof BUCKETS;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function locate(url: unknown, buckets: string[]) {
  const m = typeof url === 'string' ? url.match(STORED) : null;
  if (!m || !buckets.includes(m[1])) return null;
  try {
    return { bucket: m[1], path: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}

/** 写真・PDFの保存先は非公開。1時間だけ開けるURLに置きかえる */
async function withOpenUrls(site: Site, rows: Row[]): Promise<Row[]> {
  const supabase = getSupabaseAdmin();
  const columns = FILE_COLUMNS[site];
  const urls = rows.flatMap((row) => columns.flatMap((c) => row[c] || []));
  const signed = new Map<string, string>();
  for (const bucket of BUCKETS[site]) {
    const paths = [...new Set(urls.map((u) => locate(u, [bucket])?.path).filter(Boolean) as string[])];
    if (paths.length === 0) continue;
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
    if (error) console.error('[受付一覧] 署名に失敗:', bucket, error.message);
    for (const link of data || []) if (link.path && link.signedUrl) signed.set(`${bucket}/${link.path}`, link.signedUrl);
  }
  const open = (url: string) => {
    const file = locate(url, BUCKETS[site]);
    return file ? signed.get(`${file.bucket}/${file.path}`) || null : url;
  };
  return rows.map((row) => {
    const next = { ...row };
    for (const c of columns) next[c] = Array.isArray(row[c]) ? row[c].map(open).filter(Boolean) : row[c] ? open(row[c]) : row[c];
    return next;
  });
}

export async function GET() {
  const supabase = getSupabaseAdmin();
  const [amamori, rescue48, mitsumori, callbacks] = await Promise.all([
    supabase.from('diagnosis_sessions')
      .select('id, created_at, customer_name, customer_phone, customer_email, customer_address, building_age, damage_locations, damage_description, severity_score, estimated_cost_min, estimated_cost_max, first_aid_cost, insurance_likelihood, recommended_plan, image_urls, pdf_url, secret_code, status, admin_status, intake')
      .order('created_at', { ascending: false }).limit(LIMIT),
    supabase.from('diagnosis_records').select('*, users (name, email)').order('created_at', { ascending: false }).limit(LIMIT),
    supabase.from('estimates').select('*').order('created_at', { ascending: false }).limit(LIMIT),
    supabase.from('callback_requests').select('*').order('created_at', { ascending: false }).limit(LIMIT),
  ]);

  // 1サイトの取得に失敗しても、ほかのサイトは見られるようにして、失敗したことを画面に出す
  const failed: string[] = [];
  const full: string[] = [];
  const rows = async (site: Site, result: { data: Row[] | null; error: { message: string } | null }) => {
    if (result.error) {
      console.error('[受付一覧] 取得に失敗:', site, result.error.message);
      failed.push(site);
      return [];
    }
    if ((result.data?.length || 0) >= LIMIT) full.push(site);
    return withOpenUrls(site, result.data || []);
  };
  const [a, r, m] = await Promise.all([rows('amamori', amamori), rows('rescue48', rescue48), rows('mitsumori', mitsumori)]);
  if (callbacks.error) failed.push('callbacks');

  return NextResponse.json({
    data: {
      amamori: a,
      rescue48: r.map(({ users, ...d }) => ({ ...d, userName: users?.name, userEmail: users?.email })),
      mitsumori: m,
    },
    callbacks: callbacks.data || [],
    failed,
    full,
  });
}

/** 退去修繕・見積チェックの対応状況を変える */
export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const { site, id, status } = body || {};
  const table = site === 'rescue48' ? 'diagnosis_records' : site === 'mitsumori' ? 'estimates' : null;
  const validId = site === 'rescue48' ? /^\d{1,15}$/.test(String(id)) : /^[0-9a-f-]{36}$/i.test(String(id));
  if (!table || !validId || !STATUSES.includes(status)) return NextResponse.json({ error: '入力が正しくありません' }, { status: 400 });

  const { data, error } = await getSupabaseAdmin().from(table).update({ admin_status: status }).eq('id', id).select('id');
  if (error || !data?.length) {
    console.error('[受付一覧] 対応状況の保存に失敗:', site, error?.message);
    return NextResponse.json({ error: '保存できませんでした' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
