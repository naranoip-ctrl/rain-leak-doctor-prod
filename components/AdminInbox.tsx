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
}

export const INBOX_STATUSES = ['未対応', '連絡済み', '対応中', '成約', '失注'];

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
const parseDate = (value: string) => new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const formatDate = (value: string) =>
  parseDate(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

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

type Filter = 'all' | 'wants' | 'todo' | 'files';

export default function AdminInbox({ records, onStatusChange, onSelect, renderExtra }: {
  records: InboxRecord[];
  onStatusChange: (id: string, status: string) => Promise<void>;
  onSelect?: (id: string) => void;
  renderExtra?: (id: string) => ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const tests: Record<Filter, (r: InboxRecord) => boolean> = {
    all: () => true,
    wants: wantsContact,
    todo: (r) => r.status === '未対応',
    files: (r) => r.photos.length + r.pdfs.length > 0,
  };
  const filters: [Filter, string][] = [['all', 'すべて'], ['wants', '連絡がほしい人'], ['todo', '未対応'], ['files', '写真・PDFあり']];

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return records.filter(tests[filter]).filter((r) => {
      const text = [r.name, r.phone, r.phone.replace(/\D/g, ''), r.email, r.address, r.title, r.searchText].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, filter, query]);

  const selected = shown.find((r) => r.id === selectedId) ?? shown[0] ?? null;
  const activeId = selected?.id ?? null;

  useEffect(() => {
    setViewer(null);
    setSaveError('');
    if (activeId) onSelect?.(activeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    if (desktop.matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [mobileOpen]);

  const changeStatus = async (status: string) => {
    if (!selected) return;
    setSaving(true);
    setSaveError('');
    try {
      await onStatusChange(selected.id, status);
    } catch {
      setSaveError('保存できませんでした。もう一度お試しください。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4" role="group" aria-label="絞り込み">
        {filters.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`min-h-16 rounded-lg border px-3 py-2 text-left ${filter === key ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
            <span className="block text-sm">{label}</span>
            <span className="text-xl font-bold">{records.filter(tests[key]).length}<span className="ml-0.5 text-xs font-normal">件</span></span>
          </button>
        ))}
      </div>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="名前・電話番号・メール・内容で探す" placeholder="名前・電話番号・メール・内容で探す"
        className="mb-4 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none focus:border-slate-800" />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {shown.length === 0 && <li className="p-8 text-center text-sm text-slate-500">当てはまる受付はありません</li>}
          {shown.map((r) => (
            <li key={r.id}>
              <button type="button" aria-current={activeId === r.id} onClick={() => { setSelectedId(r.id); setMobileOpen(true); }}
                className={`flex w-full gap-3 border-l-4 p-3 text-left ${activeId === r.id ? 'border-l-slate-800 bg-slate-50' : wantsContact(r) && r.status === '未対応' ? 'border-l-red-500 hover:bg-slate-50' : 'border-l-transparent hover:bg-slate-50'}`}>
                {r.photos[0]
                  ? <Photo key={r.photos[0]} url={r.photos[0]} alt="" className="h-16 w-16 shrink-0 rounded object-cover" />
                  : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-slate-100 text-center text-xs text-slate-500">{r.pdfs.length ? 'PDF' : '写真なし'}</span>}
                <span className="min-w-0 flex-1">
                  {r.site && <span className="block text-xs font-bold text-slate-600">{r.site}</span>}
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-base font-bold text-slate-900">{r.name || 'お名前なし'}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatDate(r.createdAt).split(' ')[0]}</span>
                  </span>
                  <span className="block truncate text-sm text-slate-600">{r.title || '内容なし'}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <WishBadge wish={r.wish} />
                    <span className={r.status === '未対応' ? 'font-bold text-slate-900' : ''}>{r.status}</span>
                    {r.photos.length > 0 && <span>写真{r.photos.length}</span>}
                    {r.pdfs.length > 0 && <span>PDF{r.pdfs.length}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        {selected && (
          <div className={`${mobileOpen ? 'fixed inset-0 z-[60] overflow-y-auto bg-slate-100 p-3' : 'hidden'} lg:static lg:z-auto lg:block lg:overflow-visible lg:bg-transparent lg:p-0`}>
            <button type="button" onClick={() => setMobileOpen(false)} className="sticky top-0 z-10 mb-3 min-h-12 w-full rounded-lg bg-slate-800 text-base font-bold text-white lg:hidden">一覧に戻る</button>
            <div className="space-y-4">
              <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-500">{selected.site && <b className="mr-2 text-slate-800">{selected.site}</b>}{formatDate(selected.createdAt)} 受付</p>
                    <h2 className="break-words text-2xl font-bold text-slate-900">{selected.name || 'お名前なし'}</h2>
                    <div className="mt-1.5"><WishBadge wish={selected.wish} /></div>
                  </div>
                  <label className="text-sm text-slate-600">対応状況
                    <select value={selected.status} disabled={saving} onChange={(e) => changeStatus(e.target.value)} className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900">
                      {[...new Set([...INBOX_STATUSES, selected.status])].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </label>
                </div>
                {saveError && <p role="alert" className="mt-2 text-sm text-red-700">{saveError}</p>}
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {selected.phone
                    ? <a href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`} className="flex min-h-12 items-center justify-center rounded-md bg-slate-800 px-3 text-base font-bold text-white hover:bg-slate-700">電話 {selected.phone}</a>
                    : <p className="flex min-h-12 items-center justify-center rounded-md bg-slate-100 px-3 text-sm text-slate-500">電話番号の入力なし</p>}
                  {selected.email
                    ? <a href={`mailto:${selected.email}`} className="flex min-h-12 items-center justify-center break-all rounded-md border border-slate-800 bg-white px-3 text-sm font-bold text-slate-900 hover:bg-slate-50">メール {selected.email}</a>
                    : <p className="flex min-h-12 items-center justify-center rounded-md bg-slate-100 px-3 text-sm text-slate-500">メールの入力なし</p>}
                </div>
                {selected.address && <p className="mt-3 break-words text-sm text-slate-700">住所・地域：{selected.address}</p>}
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
            </div>
            {viewer !== null && selected.photos[viewer] && <Viewer photos={selected.photos} index={viewer} onMove={setViewer} onClose={() => setViewer(null)} />}
          </div>
        )}
      </div>
    </div>
  );
}
