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
const TABLES: Record<Site, string> = { amamori: 'diagnosis_sessions', rescue48: 'diagnosis_records', mitsumori: 'estimates' };
const TRASH = 'ごみ箱';
const validId = (site: string, id: unknown) => (site === 'rescue48' ? /^\d{1,9}$/ : /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i).test(String(id));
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
  if ((site !== 'rescue48' && site !== 'mitsumori') || !validId(site, id) || !STATUSES.includes(status)) return NextResponse.json({ error: '入力が正しくありません' }, { status: 400 });

  const { data, error } = await getSupabaseAdmin().from(TABLES[site as Site]).update({ admin_status: status }).eq('id', id).select('id');
  if (error || !data?.length) {
    console.error('[受付一覧] 対応状況の保存に失敗:', site, error?.message);
    return NextResponse.json({ error: '保存できませんでした' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

type Item = { site: Site; id: string };

/** { items: [{ site, id }] } を確かめる。1つでもおかしければ何もしない */
function readItems(body: unknown): Item[] | null {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > LIMIT) return null;
  const ok = items.every((x) => x && typeof x.site === 'string' && Object.keys(TABLES).includes(x.site) && validId(x.site, x.id));
  return ok ? items.map((x) => ({ site: x.site, id: String(x.id) })) : null;
}

/** ごみ箱に入れる・元に戻す。元の対応状況は「ごみ箱（対応中）」の形で残す */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const items = readItems(body);
  const action = body?.action;
  if (!items || (action !== 'trash' && action !== 'restore')) return NextResponse.json({ error: '入力が正しくありません' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const done: (Item & { status: string })[] = [];
  for (const { site, id } of items) {
    const { data: row } = await supabase.from(TABLES[site]).select('admin_status').eq('id', id).maybeSingle<Row>();
    if (!row) continue;
    const now: string = row.admin_status || '未対応';
    const trashed = now.startsWith(TRASH);
    const status = action === 'trash'
      ? (trashed ? now : `${TRASH}（${now}）`)
      : (trashed ? now.match(/^ごみ箱（(.+)）$/)?.[1] || '未対応' : now);
    // 読んだ時の状況のままの時だけ書く。別の画面で変わっていたら触らない
    const update = supabase.from(TABLES[site]).update({ admin_status: status }).eq('id', id);
    const { data: saved, error } = await (row.admin_status === null ? update.is('admin_status', null) : update.eq('admin_status', row.admin_status)).select('id');
    if (error) console.error('[受付一覧] ごみ箱の操作に失敗:', site, error.message);
    else if (saved?.length) done.push({ site, id, status });
  }
  return NextResponse.json({ done, failed: items.length - done.length });
}

/** 受付にひもづく記録を先に外す。1つでも失敗したら受付は消さない */
async function unlink(site: Site, id: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const jobs = site === 'amamori'
    ? [
        supabase.from('appointments').update({ diagnosis_session_id: null }).eq('diagnosis_session_id', id),
        supabase.from('diagnosis_edit_history').delete().eq('diagnosis_session_id', id),
      ]
    : site === 'rescue48'
      ? [
          supabase.from('callback_requests').update({ diagnosis_record_id: null }).eq('diagnosis_record_id', id),
          supabase.from('pdf_requests').delete().eq('diagnosis_record_id', id),
        ]
      : [];
  for (const job of jobs) {
    const { error } = await job;
    if (error) return error.message;
  }
  return null;
}

/**
 * ごみ箱に入っている受付だけを、写真・PDFごと完全に消す。ごみ箱にない受付は消さない。
 * 写真→ひもづく記録→受付の順に消すので、途中で失敗してもごみ箱に残り、もう一度消せる。
 */
export async function DELETE(request: NextRequest) {
  const items = readItems(await request.json().catch(() => null));
  if (!items) return NextResponse.json({ error: '入力が正しくありません' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const done: Item[] = [];
  for (const site of Object.keys(TABLES) as Site[]) {
    const ids = new Set(items.filter((x) => x.site === site).map((x) => x.id));
    if (!ids.size) continue;
    // ほかの受付が同じ写真を使っていないか見るため、全件を読む。読み切れない時は何も消さない
    const { data, count, error } = await supabase.from(TABLES[site]).select('*', { count: 'exact' }).limit(LIMIT);
    if (error || !data || count === null || count > data.length) {
      console.error('[受付一覧] 削除の前の確認に失敗:', site, error?.message);
      continue;
    }
    const filesOf = (row: Row) => FILE_COLUMNS[site].flatMap((c) => row[c] || []).map((u) => locate(u, BUCKETS[site])).filter((f) => f !== null);
    let rows = data as Row[];
    for (const row of rows.filter((r) => ids.has(String(r.id)) && String(r.admin_status || '').startsWith(TRASH))) {
      const others = rows.filter((r) => r !== row);
      const used = new Set(others.flatMap(filesOf).map((f) => `${f.bucket}/${f.path}`));
      const mine = filesOf(row).filter((f) => !used.has(`${f.bucket}/${f.path}`));
      let failure: string | null | undefined = null;
      for (const bucket of BUCKETS[site]) {
        const paths = [...new Set(mine.filter((f) => f.bucket === bucket).map((f) => f.path))];
        if (paths.length && !failure) failure = (await supabase.storage.from(bucket).remove(paths)).error?.message;
      }
      failure = failure || (await unlink(site, String(row.id)));
      if (!failure) {
        const { data: gone, error: deleteError } = await supabase.from(TABLES[site]).delete().eq('id', row.id).like('admin_status', `${TRASH}%`).select('id');
        failure = deleteError?.message || (gone?.length ? null : '受付が見つからない');
      }
      if (failure) {
        console.error('[受付一覧] 削除に失敗:', site, failure);
        continue;
      }
      rows = others;
      done.push({ site, id: String(row.id) });
    }
  }
  return NextResponse.json({ done, failed: items.length - done.length });
}
