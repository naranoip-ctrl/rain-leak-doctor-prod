/**
 * lib/admin/receptions.ts
 * 顧客名簿用: 3サイトの受付・お問い合わせ・予約を、同じ形で全件読む(サーバー専用)
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { toRecords } from '@/lib/admin/inbox-records';
import { toIso, type Reception, type Removed } from '@/lib/admin/people';

const PAGE = 1000;
const REMOVED_KEY = 'roster_removed';

/** 1回で読める件数に上限があるため、最後まで分けて読む */
export async function readAll(table: string, columns = '*'): Promise<any[]> {
  const rows: any[] = [];
  for (;;) {
    const { data, error } = await getSupabaseAdmin().from(table).select(columns).order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** ごみ箱の受付は入れない。読めなかった所は failed に入れて画面に知らせる */
export async function loadReceptions(): Promise<{ receptions: Reception[]; failed: string[] }> {
  const failed: string[] = [];
  const read = (label: string, table: string, columns?: string) =>
    readAll(table, columns).catch((e) => {
      console.error('[顧客名簿] 受付の取得に失敗:', e instanceof Error ? e.message : e);
      failed.push(label);
      return [] as any[];
    });
  const [amamori, rescue48, mitsumori, inquiries, appointments, callbacks] = await Promise.all([
    read('雨漏り', 'diagnosis_sessions'),
    read('退去修繕', 'diagnosis_records', '*, users (name, email)'),
    read('見積チェック', 'estimates'),
    read('お問い合わせ', 'inquiries'),
    read('現地の予約', 'appointments'),
    read('電話の予約', 'callback_requests'),
  ]);

  const diagnoses = toRecords({
    amamori,
    rescue48: rescue48.map(({ users, ...d }) => ({ ...d, userName: users?.name, userEmail: users?.email })),
    mitsumori,
  }).filter((r) => !r.status.startsWith('ごみ箱')).map((r): Reception => ({
    kind: 'diagnosis', site: r.siteKey!, id: r.id.slice(r.id.indexOf(':') + 1), createdAt: toIso(r.createdAt),
    name: r.name, phone: r.phone, email: r.email, address: r.address || '', text: r.title, status: r.status,
  }));
  const other = (kind: Reception['kind'], site: Reception['site'], rows: any[], text: (x: any) => string) => rows.map((x): Reception => ({
    kind, site, id: String(x.id), createdAt: toIso(x.created_at), name: x.customer_name || x.name || '', phone: x.customer_phone || x.phone || '',
    email: x.customer_email || '', address: x.address || '', text: text(x), status: x.status || '',
  }));
  return {
    receptions: [
      ...diagnoses,
      ...other('contact', 'amamori', inquiries, (x) => x.message || ''),
      ...other('appointment', 'amamori', appointments, (x) => [x.preferred_date, x.preferred_time, x.address].filter(Boolean).join(' ')),
      ...other('callback', 'rescue48', callbacks, (x) => [x.preferred_date, x.preferred_time, x.note].filter(Boolean).join(' ')),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    failed,
  };
}

// 名簿から消した人を、次に開いた時の自動の取り込みで戻さないための控え
export const hashKey = (key: string) => createHash('sha256').update(`roster:${key}`).digest('hex');

export async function readRemoved(): Promise<Removed[]> {
  const { data, error } = await getSupabaseAdmin().from('system_settings').select('setting_value').eq('setting_key', REMOVED_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.setting_value) return [];
  const list = JSON.parse(data.setting_value);
  if (!Array.isArray(list)) throw new Error('名簿から消した人の控えの形が正しくありません');
  return list;
}

export async function rememberRemoved(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const hashes = keys.map(hashKey);
  const at = new Date().toISOString();
  const list = [...(await readRemoved()).filter((x) => !hashes.includes(x.key)), ...hashes.map((key) => ({ key, at }))];
  const supabase = getSupabaseAdmin();
  const row = { setting_value: JSON.stringify(list), updated_at: at };
  const { data, error } = await supabase.from('system_settings').update(row).eq('setting_key', REMOVED_KEY).select('id');
  if (error) throw new Error(error.message);
  if (data?.length) return;
  const { error: insertError } = await supabase.from('system_settings').insert({ setting_key: REMOVED_KEY, ...row });
  if (insertError) throw new Error(insertError.message);
}

// 取り込みと削除が重なると、同じ人を2回足したり、消した控えを上書きしたりするため、1つずつ行う
// (サーバーは1つの処理で動いている。APIごとに別々の待ち行列にならないよう globalThis に置く)
const shared = globalThis as typeof globalThis & { rosterQueue?: Promise<unknown> };
export function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const result = (shared.rosterQueue || Promise.resolve()).then(job);
  shared.rosterQueue = result.catch(() => undefined);
  return result;
}
