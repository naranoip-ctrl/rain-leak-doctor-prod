'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Label, Textarea, Select, SelectOption, toast } from '@/components/AdminUI';
import { Button } from '@/components/Button';
import { SITE_COLORS } from '@/components/AdminInbox';
import { SiteBadge } from '@/components/SiteBadge';
import { Spinner } from '@/components/Spinner';
import { SITES, type SiteKey } from '@/lib/admin/inbox-records';
import { type Customer, type TimelineItem, addFollowUpNote, getCustomerDetail, updateCustomerFollowUp } from '@/lib/admin/data';

const FOLLOW_UP: [string, string][] = [['new', '新規'], ['contacted', '連絡済み'], ['in_progress', '対応中'], ['completed', '完了'], ['on_hold', '保留中']];
const card = 'rounded-lg border border-slate-200 bg-white p-5';
const input = 'mt-1 w-full rounded-lg border border-slate-300 px-4 py-2';

export default function CustomerDetailPage() {
  const customerId = useParams().id as string;
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('new');
  const [nextAction, setNextAction] = useState('');
  const [nextActionDate, setNextActionDate] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await getCustomerDetail(customerId);
    setCustomer(data.customer);
    setTimeline(data.timeline);
    setFailed(data.failed);
    return data.customer;
  }, [customerId]);

  useEffect(() => {
    load().then((c) => {
      setStatus(c.followUpStatus);
      setNextAction(c.nextAction || '');
      setNextActionDate(c.nextActionDate || '');
    }).catch((e) => setError(e instanceof Error ? e.message : '読み込めませんでした')).finally(() => setLoading(false));
  }, [load]);

  const saveNote = async () => {
    if (!note.trim()) return toast.error('メモを入力してください');
    setSaving(true);
    try {
      await addFollowUpNote(customerId, note.trim());
      setNote('');
      toast.success('メモを保存しました');
      await load().catch(() => toast.error('メモは保存しました。画面を開き直すと履歴に出ます'));
    } catch {
      toast.error('メモを保存できませんでした');
    } finally {
      setSaving(false);
    }
  };

  const saveFollowUp = async () => {
    setSaving(true);
    try {
      await updateCustomerFollowUp(customerId, { status, nextAction: nextAction || undefined, nextActionDate: nextActionDate || undefined });
      toast.success('対応の状況を保存しました');
    } catch {
      toast.error('対応の状況を保存できませんでした');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  const back = <Link href="/admin/customers" className="inline-flex items-center text-sm font-bold text-slate-700 underline underline-offset-4">顧客名簿に戻る</Link>;
  if (!customer) return <div>{back}<p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error || '顧客が見つかりません'}</p></div>;

  const contact = 'flex min-h-12 items-center justify-center rounded-md px-3 text-sm font-bold';
  return (
    <div>
      {back}
      <div className="mb-6 mt-2">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(SITES) as SiteKey[]).filter((key) => customer.sites[key]).map((key) => <SiteBadge key={key} site={key} count={customer.sites[key]} />)}
          {customer.lineUserId && <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-700">LINE連携済み</span>}
        </div>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">{customer.name || 'お名前なし'}</h1>
      </div>
      {failed.length > 0 && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{failed.join('・')}を読み込めませんでした。下の履歴は一部だけです。</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <section className={card}>
            <h2 className="mb-3 text-base font-bold text-slate-900">連絡先</h2>
            <div className="space-y-2">
              {customer.phone && <a href={`tel:${customer.phone.normalize('NFKC').replace(/[^\d+]/g, '')}`} className={`${contact} bg-slate-800 text-white hover:bg-slate-700`}>電話 {customer.phone}</a>}
              {customer.email && <a href={`mailto:${customer.email}`} className={`${contact} break-all border border-slate-800 bg-white text-slate-900 hover:bg-slate-50`}>メール {customer.email}</a>}
            </div>
            {customer.address && <p className="mt-3 text-sm text-slate-700">住所・地域：{customer.address}</p>}
            {customer.buildingAge && <p className="mt-1 text-sm text-slate-700">築年数：{customer.buildingAge}</p>}
          </section>

          <section className={card}>
            <h2 className="mb-3 text-base font-bold text-slate-900">対応の状況</h2>
            <div className="space-y-4">
              <div>
                <Label htmlFor="status">今の状況</Label>
                <Select value={status} onValueChange={setStatus} id="status" className="mt-1">
                  {FOLLOW_UP.map(([value, label]) => <SelectOption key={value} value={value}>{label}</SelectOption>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="nextAction">次にすること</Label>
                <input id="nextAction" type="text" placeholder="例：見積もりを送る、現地へ行く" value={nextAction} onChange={(e) => setNextAction(e.target.value)} className={input} />
              </div>
              <div>
                <Label htmlFor="nextActionDate">する日</Label>
                <input id="nextActionDate" type="date" value={nextActionDate} onChange={(e) => setNextActionDate(e.target.value)} className={input} />
              </div>
              <Button variant="primary" className="w-full" onClick={saveFollowUp} disabled={saving}>対応の状況を保存</Button>
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-3 text-base font-bold text-slate-900">対応メモ</h2>
            <Textarea aria-label="対応メモ" placeholder="電話で話した内容など" value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
            <Button variant="primary" className="mt-3 w-full" onClick={saveNote} disabled={saving}>メモを保存</Button>
          </section>
        </div>

        <section className={card}>
          <h2 className="text-base font-bold text-slate-900">これまでの受付とメモ</h2>
          <p className="mb-4 text-sm text-slate-600">3サイトの分を新しい順に並べています。</p>
          {timeline.length === 0 && <p className="py-8 text-center text-sm text-slate-600">受付もメモもありません</p>}
          <ul className="space-y-3">
            {timeline.map((item) => (
              <li key={`${item.type}:${item.site || ''}:${item.id}`} className="rounded-lg border border-slate-200 p-4" style={{ borderLeft: `6px solid ${item.site ? SITE_COLORS[item.site].main : '#94a3b8'}` }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">{item.site && <SiteBadge site={item.site} />}<b className="text-slate-900">{item.title}</b></span>
                  <span className="text-xs text-slate-600">{new Date(item.createdAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' })}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{item.description}</p>
                {item.type === 'diagnosis' && (
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                    <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800">{item.status}</span>
                    <Link href={`/admin?id=${encodeURIComponent(`${item.site}:${item.id}`)}`} className="inline-flex items-center font-bold text-slate-900 underline underline-offset-4">写真と診断結果を見る</Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
