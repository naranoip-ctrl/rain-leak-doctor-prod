'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { SITE_COLORS } from '@/components/AdminInbox';
import { SiteBadge } from '@/components/SiteBadge';
import { Spinner } from '@/components/Spinner';
import { SITES, type SiteKey } from '@/lib/admin/inbox-records';
import { type Customer, deleteCustomer, getCustomers, syncCustomers } from '@/lib/admin/data';

const SITE_KEYS = Object.keys(SITES) as SiteKey[];
const button = 'inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-sm font-bold disabled:opacity-50';
const white = `${button} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
const formatDate = (value: string) => new Date(value).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });
const digits = (value: string) => value.normalize('NFKC').replace(/\D/g, '');
// 表計算ソフトで開いた時に、お客様の入力が計算式として動かないようにする
const csvCell = (value: string | number) => `"${String(value).replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;

export default function CustomerRoster() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [site, setSite] = useState<SiteKey | 'all'>('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setNotice('');
    const problems: string[] = [];
    // 3サイトの新しい受付を足してから読む。足せなくても、今ある名簿は見られるようにする
    const missing = new Set<string>();
    try {
      const { created, failed } = await syncCustomers();
      if (created > 0) setNotice(`新しい受付から${created}人を名簿に加えました。`);
      failed.forEach((x) => missing.add(x));
    } catch (e) {
      problems.push(e instanceof Error ? e.message : '新しい受付を名簿に取り込めませんでした');
    }
    try {
      const { customers: list, failed } = await getCustomers();
      setCustomers(list);
      failed.forEach((x) => missing.add(x));
    } catch (e) {
      problems.push(e instanceof Error ? e.message : '名簿を読み込めませんでした');
    }
    if (missing.size > 0) problems.push(`${[...missing].join('・')}を読み込めなかったため、件数が足りないことがあります`);
    setError(problems.length > 0 ? `${problems.join('。')}。「最新にする」を押してください。` : '');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (id: string) => {
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteCustomer(id);
      setCustomers((list) => list.filter((c) => c.id !== id));
      setConfirmId(null);
    } catch {
      setDeleteError('消せませんでした。もう一度お試しください。');
    } finally {
      setDeleting(false);
    }
  };

  const inSite = (c: Customer, key: SiteKey | 'all') => key === 'all' || Boolean(c.sites[key]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = customers.filter((c) => inSite(c, site)).filter((c) => {
    const text = [c.name, c.email, c.phone, c.address].join(' ').toLowerCase();
    return words.every((w) => text.includes(w) || (digits(w).length >= 3 && digits(c.phone).includes(digits(w))));
  });

  const exportToCSV = () => {
    const header = ['名前', '電話番号', 'メールアドレス', '住所・地域', ...SITE_KEYS.map((key) => `${SITES[key]}の受付`), '最後の受付', '登録日'];
    const rows = shown.map((c) => [c.name, c.phone, c.email, c.address, ...SITE_KEYS.map((key) => c.sites[key] || 0), formatDate(c.lastActivity), formatDate(c.createdAt)]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' }));
    link.download = `顧客名簿_${site === 'all' ? '3サイト' : SITES[site]}_${new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  const tabs: [SiteKey | 'all', string][] = [['all', '3サイトすべて'], ...SITE_KEYS.map((key): [SiteKey, string] => [key, SITES[key]])];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">顧客名簿</h1>
          <p className="text-sm text-slate-600">電話番号かメールが分かるお客様です。新しい受付は自動で加わります。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={load} className={white}>最新にする</button>
          <button type="button" onClick={exportToCSV} disabled={shown.length === 0} className={`${button} border-slate-800 bg-slate-800 text-white hover:bg-slate-700`}>表示中の{shown.length}人をCSVで保存</button>
        </div>
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <div aria-live="polite">{notice && <p className="mb-4 rounded-lg bg-slate-800 px-4 py-3 text-sm text-white">{notice}</p>}</div>

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4" role="group" aria-label="サイト">
        {tabs.map(([key, label]) => {
          const color = key === 'all' ? { main: '#334155', soft: '#e8edf3' } : SITE_COLORS[key];
          const on = site === key;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => setSite(key)}
              style={{ backgroundColor: on ? color.main : color.soft, borderColor: color.main, color: on ? '#fff' : color.main }}
              className="min-h-16 rounded-lg border-2 px-3 py-2 text-left">
              <span className="block text-base font-bold">{label}</span>
              <span className="text-sm"><b className="text-base">{customers.filter((c) => inSite(c, key)).length}</b>人</span>
            </button>
          );
        })}
      </div>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="名前・電話番号・メール・住所で探す" placeholder="名前・電話番号・メール・住所で探す"
        className="mb-4 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-900" />

      <ul className="space-y-2">
        {shown.length === 0 && <li className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">当てはまるお客様はいません</li>}
        {shown.map((c) => {
          const mine = SITE_KEYS.filter((key) => c.sites[key]);
          const edge = mine.length === 1 ? SITE_COLORS[mine[0]].main : '#334155';
          return (
            <li key={c.id} className="rounded-lg border border-slate-200 bg-white p-4" style={{ borderLeft: `8px solid ${edge}` }}>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    {mine.map((key) => <SiteBadge key={key} site={key} count={c.sites[key]} />)}
                    {mine.length === 0 && <span className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700">今ある受付なし</span>}
                    {c.lineUserId && <span className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700">LINE連携済み</span>}
                  </div>
                  <h2 className="mt-1 break-words text-lg font-bold text-slate-900">{c.name || 'お名前なし'}</h2>
                  <p className="text-sm text-slate-600">最後の受付 {formatDate(c.lastActivity)}{c.address && `　${c.address}`}</p>
                  {c.nextAction && <p className="mt-1 text-sm font-bold text-slate-900">次にすること：{c.nextAction}{c.nextActionDate && `（${c.nextActionDate.replace(/-/g, '/')}）`}</p>}
                </div>
                <div className="flex flex-wrap gap-2 md:shrink-0 md:justify-end">
                  {c.phone && <a href={`tel:${c.phone.normalize('NFKC').replace(/[^\d+]/g, '')}`} className={white}>電話 {c.phone}</a>}
                  {c.email && <a href={`mailto:${c.email}`} className={`${white} break-all`}>メール {c.email}</a>}
                  <Link href={`/admin/customers/${c.id}`} className={`${button} border-slate-800 bg-slate-800 text-white hover:bg-slate-700`}>履歴とメモ</Link>
                  <button type="button" aria-expanded={confirmId === c.id} className={`${button} border-red-300 bg-white text-red-700 hover:bg-red-50`}
                    onClick={() => { setDeleteError(''); setConfirmId(confirmId === c.id ? null : c.id); }}>消す</button>
                </div>
              </div>
              {confirmId === c.id && (
                <div role="alertdialog" aria-label="名簿から消す前の確認" className="mt-4 rounded-lg border-2 border-red-700 bg-red-50 p-4">
                  <p className="font-bold text-red-900">この方を名簿から消します。対応メモも消え、元には戻せません。</p>
                  <p className="mt-1 text-sm text-slate-700">診断の受付は残ります。受付も消す時は「受付一覧」でごみ箱に入れてください。同じ方から新しい受付があると、また名簿に入ります。</p>
                  {deleteError && <p role="alert" className="mt-2 text-sm text-red-800">{deleteError}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={deleting} onClick={() => handleDelete(c.id)} className={`${button} border-red-700 bg-red-700 text-white hover:bg-red-800`}>{deleting ? '消しています' : '名簿から消す'}</button>
                    <button type="button" disabled={deleting} onClick={() => setConfirmId(null)} className={white}>やめる</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
