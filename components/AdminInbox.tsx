'use client';

// 受付一覧(3サイト共通の部品)。左=一覧、右=お客様→写真・PDF→診断結果。スマホは押すと全画面で開く。
import { useEffect, useMemo, useState, type ReactNode } from 'react';

export type ContactWish = 'phone' | 'email' | 'visit' | 'none' | null;

export interface InboxRecord {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  email: string;
  address?: string;
  wish: ContactWish;
  status: string;
  title: string;
  amount?: string;
  level?: { label: string; tone: 'high' | 'mid' | 'low' | 'plain' };
  photos: string[];
  pdfs: { label: string; url: string }[];
  result?: [string, string][];
  answers?: [string, string][];
  searchText?: string;
  site?: string; // 複数サイトをまとめて見る時だけ使う
  siteKey?: keyof typeof SITE_COLORS;
}

/** サイトごとの色。一覧の左の帯・札・詳細の見出しに使う */
export const SITE_COLORS = {
  amamori: { main: '#1b5fa6', soft: '#e6f0fa' },
  rescue48: { main: '#b8480a', soft: '#fdeee2' },
  mitsumori: { main: '#1d7446', soft: '#e5f4ea' },
} as const;
const PLAIN = { main: '#334155', soft: '#f1f5f9' };
const colorOf = (r: InboxRecord) => (r.siteKey ? SITE_COLORS[r.siteKey] : PLAIN);

export const INBOX_STATUSES = ['未対応', '連絡済み', '対応中', '成約', '失注'];
const STATUS_CLASS: Record<string, string> = {
  未対応: 'bg-slate-900 text-white',
  連絡済み: 'bg-sky-100 text-sky-900',
  対応中: 'bg-amber-100 text-amber-900',
  成約: 'bg-emerald-100 text-emerald-900',
  失注: 'bg-slate-200 text-slate-600',
};

// ごみ箱に入れた受付は、元の対応状況を覚えておくため「ごみ箱（対応中）」の形で保存する
export const isTrashed = (status: string) => status.startsWith('ごみ箱');

const WISH: Record<string, { label: string; className: string }> = {
  phone: { label: '電話がほしい', className: 'bg-red-600 text-white' },
  email: { label: 'メールがほしい', className: 'bg-red-600 text-white' },
  visit: { label: '現地点検を希望', className: 'bg-red-600 text-white' },
  none: { label: '連絡は不要', className: 'bg-slate-200 text-slate-700' },
  unknown: { label: '連絡希望は未回答', className: 'border border-slate-300 text-slate-600' },
};
const TONE = {
  high: 'bg-red-100 text-red-800', mid: 'bg-amber-100 text-amber-900', low: 'bg-emerald-100 text-emerald-800', plain: 'bg-slate-100 text-slate-700',
};

const wantsContact = (r: InboxRecord) => r.wish === 'phone' || r.wish === 'email' || r.wish === 'visit';
// 名前・メール・入力内容・電話番号から、試しに送った受付らしいものを拾う(自動では消さない)
const looksLikeTest = (r: InboxRecord) =>
  /テスト|てすと|ダミー|動作確認|test|dummy|example\.(?:com|jp)/i.test([r.name, r.email, ...(r.answers || []).map(([, value]) => value)].join('\n'))
  || /^(.)\1+$/.test(r.name.trim())
  || /0000000|1111111|12345678/.test(r.phone.replace(/\D/g, ''));
const parseDate = (value: string) => new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const formatDate = (value: string) =>
  parseDate(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const monthOf = (value: string) => parseDate(value).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long' });

function WishBadge({ wish }: { wish: ContactWish }) {
  const item = WISH[wish ?? 'unknown'];
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold ${item.className}`}>{item.label}</span>;
}

function Photo({ url, alt, className }: { url: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`flex items-center justify-center bg-slate-100 p-1 text-center text-xs text-slate-500 ${className}`}>表示できません</span>;
  return <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />;
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-slate-100">
      {rows.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-[9rem_1fr]">
          <dt className="text-sm text-slate-500">{label}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words text-sm leading-6 text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="mb-3 text-base font-bold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}

function PdfItem({ label, url }: { label: string; url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md bg-slate-800 px-4 text-sm font-bold text-white hover:bg-slate-700">{label}を開く</a>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="hidden min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 lg:inline-flex">{open ? '閉じる' : 'ここで見る'}</button>
      </div>
      {open && <iframe src={url} title={label} className="mt-3 hidden h-[70vh] w-full rounded-md border border-slate-200 lg:block" />}
    </div>
  );
}

function Viewer({ photos, index, onMove, onClose }: { photos: string[]; index: number; onMove: (i: number) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < photos.length - 1) onMove(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onMove(index - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, photos.length, onMove, onClose]);
  const button = 'min-h-11 rounded-md bg-white px-4 text-sm font-bold text-slate-900 disabled:opacity-30';
  return (
    <div role="dialog" aria-modal="true" aria-label="写真の拡大" className="fixed inset-0 z-[90] flex flex-col bg-black/90 p-3" onClick={onClose}>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <img src={photos[index]} alt={`写真 ${index + 1}`} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-3" onClick={(e) => e.stopPropagation()}>
        <button type="button" className={button} disabled={index === 0} onClick={() => onMove(index - 1)}>前へ</button>
        <span className="px-2 text-sm text-white">{index + 1} / {photos.length}</span>
        <button type="button" className={button} disabled={index === photos.length - 1} onClick={() => onMove(index + 1)}>次へ</button>
        <a className={`${button} inline-flex items-center`} href={photos[index]} target="_blank" rel="noopener noreferrer">原寸で開く</a>
        <button type="button" autoFocus className={button} onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}

type Filter = 'all' | 'wants' | 'todo' | 'active' | 'test' | 'trash';

export default function AdminInbox({ records, onStatusChange, onSelect, renderExtra, onTrash, onRestore, onDelete }: {
  records: InboxRecord[];
  onStatusChange: (id: string, status: string) => Promise<void>;
  onSelect?: (id: string) => void;
  renderExtra?: (id: string) => ReactNode;
  /** 3つとも渡した時だけ、まとめて選ぶ・ごみ箱・完全に消すが使える */
  onTrash?: (ids: string[]) => Promise<void>;
  onRestore?: (ids: string[]) => Promise<void>;
  onDelete?: (ids: string[]) => Promise<void>;
}) {
  const canTrash = Boolean(onTrash && onRestore && onDelete);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: string[] } | null>(null);

  const live = (r: InboxRecord) => !isTrashed(r.status);
  const tests: Record<Filter, (r: InboxRecord) => boolean> = {
    all: live,
    wants: (r) => live(r) && wantsContact(r) && !['成約', '失注'].includes(r.status),
    todo: (r) => r.status === '未対応',
    active: (r) => r.status === '連絡済み' || r.status === '対応中',
    test: (r) => live(r) && looksLikeTest(r),
    trash: (r) => isTrashed(r.status),
  };
  const filters: [Filter, string][] = [['all', 'すべて'], ['wants', '連絡がほしい人'], ['todo', '未対応'], ['active', '連絡済み・対応中']];
  const tools: [Filter, string][] = [['test', 'テストらしい受付'], ['trash', 'ごみ箱']];

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return records.filter(tests[filter]).filter((r) => {
      const text = [r.name, r.phone, r.phone.replace(/\D/g, ''), r.email, r.address, r.title, r.site, r.searchText].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, filter, query]);

  const selected = shown.find((r) => r.id === selectedId) ?? shown[0] ?? null;
  const activeId = selected?.id ?? null;
  // 絞り込みを変えて見えなくなった受付は、選ばれていても対象にしない
  const pickedShown = picked.filter((id) => shown.some((r) => r.id === id));

  useEffect(() => {
    setViewer(null);
    setConfirming(null);
    if (activeId) onSelect?.(activeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => { setPicked([]); setConfirming(null); }, [filter, query]);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    if (desktop.matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [mobileOpen]);

  const run = async (job: () => Promise<void>, done?: { text: string; undo?: string[] }) => {
    setSaving(true);
    setSaveError('');
    setNotice(null);
    try {
      await job();
      if (done) setNotice(done);
      return true;
    } catch (e) {
      setSaveError(e instanceof Error && e.message ? e.message : '保存できませんでした。もう一度お試しください。');
      return false;
    } finally {
      setSaving(false);
      setConfirming(null);
    }
  };
  const changeStatus = (status: string) => {
    if (selected && status !== selected.status) run(() => onStatusChange(selected.id, status));
  };
  const finish = (ok: boolean) => { if (ok) { setMobileOpen(false); setPicked([]); } };
  const trash = async (ids: string[]) => finish(await run(() => onTrash!(ids), { text: `${ids.length}件をごみ箱に移しました。`, undo: ids }));
  const restore = async (ids: string[]) => finish(await run(() => onRestore!(ids), { text: `${ids.length}件を元に戻しました。` }));
  const remove = async (ids: string[]) => finish(await run(() => onDelete!(ids), { text: `${ids.length}件を完全に消しました。` }));

  const inTrash = filter === 'trash';
  const tool = 'min-h-11 rounded-md border px-3 text-sm font-bold disabled:opacity-50';
  const toolOff = `${tool} border-slate-300 bg-white text-slate-700 hover:border-slate-500`;
  const toolOn = `${tool} border-slate-800 bg-slate-800 text-white`;
  const danger = 'min-h-11 rounded-md bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50';

  const confirmBox = (ids: string[]) => confirming !== null && ids.length > 0 && confirming.join() === ids.join() && (
    <div role="alertdialog" aria-label="完全に消す前の確認" className="mt-3 rounded-lg border-2 border-red-700 bg-red-50 p-4">
      <p className="text-base font-bold text-red-900">{ids.length}件を、写真・PDFも含めて完全に消します。元には戻せません。</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={danger} disabled={saving} onClick={() => remove(ids)}>{saving ? '消しています' : `${ids.length}件を完全に消す`}</button>
        <button type="button" className={toolOff} disabled={saving} onClick={() => setConfirming(null)}>やめる</button>
      </div>
    </div>
  );
  const errorLine = saveError && <p role="alert" className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{saveError}</p>;

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4" role="group" aria-label="絞り込み">
        {filters.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`min-h-16 rounded-lg border px-3 py-2 text-left ${filter === key ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
            <span className="block text-sm">{label}</span>
            <span className="text-xl font-bold">{records.filter(tests[key]).length}<span className="ml-0.5 text-xs font-normal">件</span></span>
          </button>
        ))}
      </div>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="名前・電話番号・メール・内容で探す" placeholder="名前・電話番号・メール・内容で探す"
        className="mb-3 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none focus:border-slate-800" />

      {canTrash && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={picking} className={picking ? toolOn : toolOff} onClick={() => { setPicking(!picking); setPicked([]); setConfirming(null); }}>{picking ? '選ぶのをやめる' : 'まとめて選ぶ'}</button>
          {tools.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(filter === key ? 'all' : key)} className={filter === key ? toolOn : toolOff}>{label} {records.filter(tests[key]).length}件</button>
          ))}
        </div>
      )}
      {filter === 'test' && <p className="mb-3 text-sm text-slate-600">名前や内容に「テスト」などが入っている受付です。本物のお客様が混ざることもあるので、中身を見てから消してください。</p>}
      {inTrash && <p className="mb-3 text-sm text-slate-600">ごみ箱の受付は、ほかの一覧と件数には入りません。「元に戻す」で戻せます。</p>}

      {picking && (
        <div className="sticky top-[72px] z-20 mb-3 rounded-lg border border-slate-400 bg-white p-3 lg:top-0">
          <div className="flex flex-wrap items-center gap-2">
            <b className="mr-1 text-base text-slate-900">{pickedShown.length}件を選択中</b>
            <button type="button" className={toolOff} disabled={!shown.length} onClick={() => { setConfirming(null); setPicked(pickedShown.length === shown.length ? [] : shown.map((r) => r.id)); }}>{shown.length > 0 && pickedShown.length === shown.length ? '選択を外す' : `表示中の${shown.length}件を全部選ぶ`}</button>
            {inTrash ? (
              <>
                <button type="button" className={toolOff} disabled={saving || !pickedShown.length} onClick={() => restore(pickedShown)}>元に戻す</button>
                <button type="button" className={danger} disabled={saving || !pickedShown.length} onClick={() => setConfirming(pickedShown)}>完全に消す</button>
              </>
            ) : <button type="button" className={danger} disabled={saving || !pickedShown.length} onClick={() => trash(pickedShown)}>ごみ箱に入れる</button>}
          </div>
          {confirmBox(pickedShown)}
        </div>
      )}

      <div aria-live="polite">
        {notice && (
          <p className="mb-3 flex min-h-11 flex-wrap items-center gap-3 rounded-lg bg-slate-800 px-4 py-2 text-sm text-white">
            {notice.text}
            {notice.undo && <button type="button" disabled={saving} className="min-h-11 font-bold underline underline-offset-4" onClick={() => restore(notice.undo!)}>元に戻す</button>}
          </p>
        )}
      </div>
      {errorLine}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <ul className="space-y-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1">
          {shown.length === 0 && <li className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">当てはまる受付はありません</li>}
          {shown.map((r, i) => {
            const color = colorOf(r);
            const month = monthOf(r.createdAt);
            const checked = pickedShown.includes(r.id);
            const on = picking ? checked : activeId === r.id;
            return (
              <li key={r.id}>
                {(i === 0 || monthOf(shown[i - 1].createdAt) !== month) && <p className="px-1 pb-1 pt-2 text-sm font-bold text-slate-600">{month}</p>}
                <button type="button" aria-current={!picking && on ? true : undefined} aria-pressed={picking ? checked : undefined}
                  onClick={() => {
                    if (picking) {
                      setConfirming(null);
                      setPicked(checked ? pickedShown.filter((id) => id !== r.id) : [...pickedShown, r.id]);
                      return;
                    }
                    setSaveError('');
                    setSelectedId(r.id);
                    setMobileOpen(true);
                  }}
                  style={{ borderLeft: `8px solid ${color.main}`, backgroundColor: on ? color.soft : '#fff', boxShadow: on ? `inset 0 0 0 2px ${color.main}` : undefined }}
                  className="flex w-full gap-3 rounded-lg border border-slate-200 p-3 text-left">
                  {picking && <span aria-hidden="true" className={`mt-5 flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 text-sm font-bold ${checked ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-400 bg-white'}`}>{checked ? '✓' : ''}</span>}
                  {r.photos[0]
                    ? <Photo key={r.photos[0]} url={r.photos[0]} alt="" className="h-16 w-16 shrink-0 rounded object-cover" />
                    : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-slate-100 text-center text-xs text-slate-500">{r.pdfs.length ? 'PDF' : '写真なし'}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      {r.site ? <span className="rounded px-1.5 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: color.main }}>{r.site}</span> : <span />}
                      <span className="shrink-0 text-xs text-slate-600">{formatDate(r.createdAt).replace(/^\d+\//, '')}</span>
                    </span>
                    <span className="mt-1 block truncate text-base font-bold text-slate-900">{r.name || 'お名前なし'}</span>
                    <span className="block truncate text-sm text-slate-600">{r.title || '内容なし'}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      {r.wish && <WishBadge wish={r.wish} />}
                      <span className={`rounded px-2 py-0.5 font-bold ${STATUS_CLASS[r.status] || 'bg-slate-200 text-slate-700'}`}>{r.status}</span>
                      {r.photos.length > 0 && <span>写真{r.photos.length}</span>}
                      {r.pdfs.length > 0 && <span>PDF{r.pdfs.length}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {selected && (
          <div className={`${mobileOpen ? 'fixed inset-0 z-[60] overflow-y-auto bg-slate-100 p-3' : 'hidden'} lg:static lg:z-auto lg:block lg:overflow-visible lg:bg-transparent lg:p-0`}>
            <button type="button" onClick={() => setMobileOpen(false)} className="sticky top-0 z-10 mb-3 min-h-12 w-full rounded-lg bg-slate-800 text-base font-bold text-white lg:hidden">一覧に戻る</button>
            {mobileOpen && <div className="lg:hidden">{errorLine}</div>}
            <div className="space-y-4">
              <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <p className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm text-white sm:px-5" style={{ backgroundColor: colorOf(selected).main }}>
                  <b className="text-base">{selected.site || '受付'}</b><span>{formatDate(selected.createdAt)} 受付</span>
                </p>
                <div className="p-4 sm:p-5">
                  <h2 className="break-words text-2xl font-bold text-slate-900">{selected.name || 'お名前なし'}</h2>
                  <div className="mt-1.5"><WishBadge wish={selected.wish} /></div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {selected.phone
                      ? <a href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`} className="flex min-h-12 items-center justify-center rounded-md bg-slate-800 px-3 text-base font-bold text-white hover:bg-slate-700">電話 {selected.phone}</a>
                      : <p className="flex min-h-12 items-center justify-center rounded-md bg-slate-100 px-3 text-sm text-slate-500">電話番号の入力なし</p>}
                    {selected.email
                      ? <a href={`mailto:${selected.email}`} className="flex min-h-12 items-center justify-center break-all rounded-md border border-slate-800 bg-white px-3 text-sm font-bold text-slate-900 hover:bg-slate-50">メール {selected.email}</a>
                      : <p className="flex min-h-12 items-center justify-center rounded-md bg-slate-100 px-3 text-sm text-slate-500">メールの入力なし</p>}
                  </div>
                  {selected.address && <p className="mt-3 break-words text-sm text-slate-700">住所・地域：{selected.address}</p>}

                  <div className="mt-4 border-t border-slate-200 pt-4">
                    {isTrashed(selected.status) ? (
                      <>
                        <p className="mb-2 text-sm text-slate-700">この受付はごみ箱に入っています。</p>
                        {canTrash && (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className={toolOff} disabled={saving} onClick={() => restore([selected.id])}>元に戻す</button>
                            <button type="button" className={danger} disabled={saving} onClick={() => setConfirming([selected.id])}>完全に消す</button>
                          </div>
                        )}
                        {!picking && confirmBox([selected.id])}
                      </>
                    ) : (
                      <>
                        <p className="mb-2 text-sm font-bold text-slate-700">対応状況（押すとすぐ保存されます）</p>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="対応状況">
                          {[...new Set([...INBOX_STATUSES, selected.status])].map((status) => (
                            <button key={status} type="button" disabled={saving} aria-pressed={status === selected.status} onClick={() => changeStatus(status)}
                              style={status === selected.status ? { backgroundColor: colorOf(selected).main, borderColor: colorOf(selected).main, color: '#fff' } : undefined}
                              className={toolOff}>{status}</button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </section>

              <Section title={`写真・PDF（写真${selected.photos.length}枚・PDF${selected.pdfs.length}件）`}>
                {selected.photos.length + selected.pdfs.length === 0 && <p className="text-sm text-slate-500">添付はありません</p>}
                {selected.photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                    {selected.photos.map((url, i) => (
                      <button key={url} type="button" onClick={() => setViewer(i)} aria-label={`写真 ${i + 1} を大きく見る`} className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                        <Photo url={url} alt={`写真 ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                {selected.pdfs.length > 0 && <div className="mt-3 space-y-2">{selected.pdfs.map((p) => <PdfItem key={p.url} {...p} />)}</div>}
              </Section>

              {(selected.result?.length || selected.level || selected.amount) && (
                <Section title="診断結果">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {selected.level && <span className={`rounded px-2.5 py-1 text-sm font-bold ${TONE[selected.level.tone]}`}>{selected.level.label}</span>}
                    {selected.amount && <span className="text-xl font-bold text-slate-900">{selected.amount}</span>}
                  </div>
                  {selected.result && <Rows rows={selected.result} />}
                </Section>
              )}
              {selected.answers?.some(([, v]) => v) && <Section title="お客様の入力内容"><Rows rows={selected.answers} /></Section>}
              {renderExtra?.(selected.id)}
              {canTrash && !isTrashed(selected.status) && (
                <button type="button" disabled={saving} onClick={() => trash([selected.id])} className="min-h-11 w-full rounded-md border border-red-300 bg-white px-4 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">この受付をごみ箱に入れる（あとで戻せます）</button>
              )}
            </div>
            {viewer !== null && selected.photos[viewer] && <Viewer photos={selected.photos} index={viewer} onMove={setViewer} onClose={() => setViewer(null)} />}
          </div>
        )}
      </div>
    </div>
  );
}
