'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AdminInbox, { type ContactWish, type InboxRecord } from '@/components/AdminInbox';
import { Spinner } from '@/components/Spinner';
import { getDashboardData, getInbox, updateDiagnosisStatus, type Appointment, type Contact } from '@/lib/admin/data';

const INSURANCE: Record<string, string> = { high: '高い', medium: '中くらい', low: '低い', none: 'なし' };
const yen = (n?: number | null) => `${(n || 0).toLocaleString('ja-JP')}円`;
const filled = (value?: string | null) => (value && value !== '未入力' && value !== '匿名希望' ? value : '');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toRecord(d: any): InboxRecord {
  const intake = d.intake || {};
  const score = d.severity_score || 0;
  const done = d.status === 'completed' || d.status === 'pdf_failed' || !d.status;
  const wish: ContactWish = intake.contactWish || (intake.requestType === '現地点検' ? 'visit' : null);
  return {
    id: d.id,
    createdAt: d.created_at,
    name: filled(d.customer_name),
    phone: filled(d.customer_phone),
    email: d.customer_email || '',
    address: [intake.prefecture, d.customer_address].filter(Boolean).join(' '),
    wish,
    status: d.admin_status || '未対応',
    title: done ? d.damage_locations || '' : d.status === 'error' ? '診断に失敗しました' : '診断中',
    amount: done && d.estimated_cost_max ? `${yen(d.estimated_cost_min)}〜${yen(d.estimated_cost_max)}` : undefined,
    level: done ? { label: `重症度 ${score}/10`, tone: score >= 7 ? 'high' : score >= 4 ? 'mid' : 'low' } : undefined,
    photos: d.image_urls || [],
    pdfs: d.pdf_url ? [{ label: '診断レポートPDF', url: d.pdf_url }] : [],
    result: [
      ['損傷の場所', d.damage_locations || ''],
      ['診断の内容', d.damage_description || ''],
      ['応急処置の目安', d.first_aid_cost ? yen(d.first_aid_cost) : ''],
      ['火災保険の可能性', INSURANCE[d.insurance_likelihood] || ''],
      ['おすすめの対応', d.recommended_plan || ''],
    ],
    answers: [
      ['症状・状況', intake.leakSituation || ''],
      ['ご希望', intake.requestType || ''],
      ['他社の見積もり', intake.hasQuote || ''],
      ['築年数', d.building_age || ''],
      ['LINEの合言葉', d.secret_code || ''],
    ],
  };
}

export default function AdminHome() {
  const [records, setRecords] = useState<InboxRecord[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [inbox, dashboard] = await Promise.all([getInbox(), getDashboardData()]);
      setRecords(inbox.map(toRecord));
      setContacts(dashboard.contacts);
      setAppointments(dashboard.appointments);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'データの取得に失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (id: string, status: string) => {
    await updateDiagnosisStatus(id, status);
    setRecords((list) => list.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">受付一覧</h1>
        <button type="button" onClick={load} className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">最新にする</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}

      {(contacts.length > 0 || appointments.length > 0) && (
        <details className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-slate-900">お問い合わせ {contacts.length}件・予約 {appointments.length}件</summary>
          <ul className="mt-3 divide-y divide-slate-100 text-sm leading-6 text-slate-700">
            {contacts.map((c) => <li key={c.id} className="break-words py-3"><b>{c.name || 'お名前なし'}</b> {c.phone} {c.email}<br />{c.message}</li>)}
            {appointments.map((a) => <li key={a.id} className="break-words py-3"><b>{a.name || 'お名前なし'}</b> {a.phone} {a.email}<br />希望日時：{a.preferredDate} {a.preferredTime}　{a.address}<br />{a.notes}</li>)}
          </ul>
        </details>
      )}

      <AdminInbox
        records={records}
        onStatusChange={changeStatus}
        renderExtra={(id) => (
          <Link href={`/admin/diagnosis/${id}/edit`} className="flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50">診断内容の編集・変更の履歴</Link>
        )}
      />
    </div>
  );
}
