'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AdminInbox, { SITE_COLORS, isTrashed, type InboxRecord } from '@/components/AdminInbox';
import { Spinner } from '@/components/Spinner';
import { deleteInbox, getDashboardData, getInbox, moveInbox, updateDiagnosisStatus, updateInboxStatus, type Appointment, type Contact } from '@/lib/admin/data';
import { SITES, toRecords, type SiteKey } from '@/lib/admin/inbox-records';

type Callback = { id: number; name?: string; phone?: string; preferred_date?: string; preferred_time?: string; note?: string };
const FAILED: Record<string, string> = { ...SITES, callbacks: '退去修繕の電話予約' };
const split = (id: string) => [id.slice(0, id.indexOf(':')) as SiteKey, id.slice(id.indexOf(':') + 1)] as const;
const extra = 'flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-center text-sm font-bold text-slate-700 hover:bg-slate-50';

export default function AdminHome() {
  return <Suspense fallback={<div className="flex justify-center py-20"><Spinner size="lg" /></div>}><Inbox /></Suspense>;
}

function Inbox() {
  // 顧客名簿から開いた時は、その受付だけを出す
  const only = useSearchParams().get('id');
  const [records, setRecords] = useState<InboxRecord[]>([]);
  const [site, setSite] = useState<SiteKey | 'all'>('all');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [inbox, dashboard] = await Promise.all([getInbox(), getDashboardData()]);
      setRecords(toRecords(inbox.data));
      setCallbacks(inbox.callbacks);
      setContacts(dashboard.contacts);
      setAppointments(dashboard.appointments);
      if (inbox.failed.length > 0) setError(`${inbox.failed.map((key) => FAILED[key] || key).join('・')}を読み込めませんでした。「最新にする」を押してください。`);
      else if (inbox.full.length > 0) setError(`${inbox.full.map((key) => FAILED[key] || key).join('・')}の受付が1000件を超えたため、古い受付は表示していません。`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'データの取得に失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (id: string, status: string) => {
    const [key, rowId] = split(id);
    await (key === 'amamori' ? updateDiagnosisStatus(rowId, status) : updateInboxStatus(key, rowId, status));
    setRecords((list) => list.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const toItems = (ids: string[]) => ids.map((id) => ({ site: split(id)[0], id: split(id)[1] }));
  const move = (action: 'trash' | 'restore') => async (ids: string[]) => {
    const { done, failed } = await moveInbox(action, toItems(ids));
    const status = new Map(done.map((d) => [`${d.site}:${d.id}`, d.status]));
    setRecords((list) => list.map((r) => ({ ...r, status: status.get(r.id) ?? r.status })));
    if (failed > 0) throw new Error(`${failed}件は動かせませんでした。「最新にする」を押して、もう一度お試しください。`);
  };
  const remove = async (ids: string[]) => {
    const { done, failed } = await deleteInbox(toItems(ids));
    const gone = new Set(done.map((d) => `${d.site}:${d.id}`));
    setRecords((list) => list.filter((r) => !gone.has(r.id)));
    if (failed > 0) throw new Error(`${failed}件は消せませんでした。「最新にする」を押して、もう一度お試しください。`);
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  const tabs: [SiteKey | 'all', string][] = [['all', '3サイトすべて'], ...(Object.entries(SITES) as [SiteKey, string][])];

  const errorBox = <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>;
  const inbox = (list: InboxRecord[]) => (
    <AdminInbox
      records={list}
      onStatusChange={changeStatus}
      onTrash={move('trash')}
      onRestore={move('restore')}
      onDelete={remove}
      renderExtra={(id) => {
        const [key, rowId] = split(id);
        if (key === 'amamori') return <Link href={`/admin/diagnosis/${rowId}/edit`} className={extra}>診断内容の編集・変更の履歴</Link>;
        if (key === 'mitsumori') return <a href={`https://third-place-ai.jp/r/${rowId}`} target="_blank" rel="noopener noreferrer" className={extra}>お客様に見えるレポートを開く</a>;
        return <a href="https://aitaikyoshuzen-rescue48.com/admin" target="_blank" rel="noopener noreferrer" className={extra}>LINE送信・PDF管理は退去修繕の画面で開く</a>;
      }}
    />
  );

  if (only) {
    const record = records.filter((r) => r.id === only);
    return (
      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">受付の内容</h1>
          <Link href="/admin" className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">すべての受付を見る</Link>
        </div>
        {error && errorBox}
        {record.length > 0 ? inbox(record) : !error && <p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">この受付は見つかりませんでした。</p>}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">受付一覧</h1>
        <button type="button" onClick={load} className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">最新にする</button>
      </div>
      {error && errorBox}

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4" role="group" aria-label="サイト">
        {tabs.map(([key, label]) => {
          const color = key === 'all' ? { main: '#334155', soft: '#f1f5f9' } : SITE_COLORS[key];
          const mine = records.filter((r) => (key === 'all' || r.siteKey === key) && !isTrashed(r.status));
          const on = site === key;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => setSite(key)}
              style={{ backgroundColor: on ? color.main : color.soft, borderColor: color.main, color: on ? '#fff' : color.main }}
              className="min-h-16 rounded-lg border-2 px-3 py-2 text-left">
              <span className="block text-base font-bold">{label}</span>
              <span className="text-sm">未対応 <b className="text-base">{mine.filter((r) => r.status === '未対応').length}</b> / 全{mine.length}件</span>
            </button>
          );
        })}
      </div>

      {(contacts.length > 0 || appointments.length > 0 || callbacks.length > 0) && (
        <details className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-slate-900">診断以外の連絡：雨漏りのお問い合わせ {contacts.length}件・雨漏りの現地予約 {appointments.length}件・退去修繕の電話予約 {callbacks.length}件</summary>
          <ul className="mt-3 divide-y divide-slate-100 text-sm leading-6 text-slate-700">
            {callbacks.map((c) => <li key={`cb${c.id}`} className="break-words py-3"><b>{c.name || 'お名前なし'}</b> {c.phone}<br />退去修繕の電話予約　{c.preferred_date} {c.preferred_time}<br />{c.note}</li>)}
            {contacts.map((c) => <li key={c.id} className="break-words py-3"><b>{c.name || 'お名前なし'}</b> {c.phone} {c.email}<br />{c.message}</li>)}
            {appointments.map((a) => <li key={a.id} className="break-words py-3"><b>{a.name || 'お名前なし'}</b> {a.phone} {a.email}<br />希望日時：{a.preferredDate} {a.preferredTime}　{a.address}<br />{a.notes}</li>)}
          </ul>
        </details>
      )}

      {inbox(site === 'all' ? records : records.filter((r) => r.siteKey === site))}
    </div>
  );
}
