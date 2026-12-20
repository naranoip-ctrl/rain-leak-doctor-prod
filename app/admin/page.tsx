'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AdminInbox, { type InboxRecord } from '@/components/AdminInbox';
import { Spinner } from '@/components/Spinner';
import { getDashboardData, getInbox, updateDiagnosisStatus, updateInboxStatus, type Appointment, type Contact } from '@/lib/admin/data';
import { SITES, toRecords, type SiteKey } from '@/lib/admin/inbox-records';

type Callback = { id: number; name?: string; phone?: string; preferred_date?: string; preferred_time?: string; note?: string };
const FAILED: Record<string, string> = { ...SITES, callbacks: '退去修繕の電話予約' };
const split = (id: string) => [id.slice(0, id.indexOf(':')) as SiteKey, id.slice(id.indexOf(':') + 1)] as const;
const extra = 'flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-center text-sm font-bold text-slate-700 hover:bg-slate-50';

export default function AdminHome() {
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

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  const tabs: [SiteKey | 'all', string][] = [['all', '3サイトすべて'], ...(Object.entries(SITES) as [SiteKey, string][])];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">受付一覧</h1>
        <button type="button" onClick={load} className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">最新にする</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4" role="group" aria-label="サイト">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={site === key} onClick={() => setSite(key)}
            style={site === key ? { backgroundColor: '#24483f', color: '#fff', borderColor: '#24483f' } : undefined}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700">
            {label}
          </button>
        ))}
      </div>

      {(contacts.length > 0 || appointments.length > 0 || callbacks.length > 0) && (
        <details className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-slate-900">お問い合わせ {contacts.length}件・現地の予約 {appointments.length}件・退去修繕の電話予約 {callbacks.length}件</summary>
          <ul className="mt-3 divide-y divide-slate-100 text-sm leading-6 text-slate-700">
            {callbacks.map((c) => <li key={`cb${c.id}`} className="break-words py-3"><b>{c.name || 'お名前なし'}</b> {c.phone}<br />退去修繕の電話予約　{c.preferred_date} {c.preferred_time}<br />{c.note}</li>)}
            {contacts.map((c) => <li key={c.id} className="break-words py-3"><b>{c.name || 'お名前なし'}</b> {c.phone} {c.email}<br />{c.message}</li>)}
            {appointments.map((a) => <li key={a.id} className="break-words py-3"><b>{a.name || 'お名前なし'}</b> {a.phone} {a.email}<br />希望日時：{a.preferredDate} {a.preferredTime}　{a.address}<br />{a.notes}</li>)}
          </ul>
        </details>
      )}

      <AdminInbox
        records={site === 'all' ? records : records.filter((r) => split(r.id)[0] === site)}
        onStatusChange={changeStatus}
        renderExtra={(id) => {
          const [key, rowId] = split(id);
          if (key === 'amamori') return <Link href={`/admin/diagnosis/${rowId}/edit`} className={extra}>診断内容の編集・変更の履歴</Link>;
          if (key === 'mitsumori') return <a href={`https://third-place-ai.jp/r/${rowId}`} target="_blank" rel="noopener noreferrer" className={extra}>お客様に見えるレポートを開く</a>;
          return <a href="https://aitaikyoshuzen-rescue48.com/admin" target="_blank" rel="noopener noreferrer" className={extra}>LINE送信・PDF管理は退去修繕の画面で開く</a>;
        }}
      />

      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
        <a className="inline-flex min-h-11 items-center underline" href="https://aitaikyoshuzen-rescue48.com/admin" target="_blank" rel="noopener noreferrer">退去修繕の画面（PDF管理・分析）</a>
        <a className="inline-flex min-h-11 items-center underline" href="https://third-place-ai.jp/admin" target="_blank" rel="noopener noreferrer">見積チェックの画面（CSV・統計・削除）</a>
      </div>
    </div>
  );
}
