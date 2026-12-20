'use client';

// 診断を頼み終えた人に、地域を任意で聞く。先に押すだけの選択肢を出し、選んだ人にだけ市区町村を聞く。
import { useState } from 'react';

const NEAR = ['大阪府', '兵庫県', '京都府', '奈良県', '滋賀県', '和歌山県'];
const OTHERS = ('北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 '
  + '鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県').split(' ');

export default function AreaAsk({ question, note, initial = '', withCity = true, replyFor, onSave }: {
  question: string;
  note: string;
  /** すでに分かっている都道府県。ある時は市区町村だけを聞く */
  initial?: string;
  withCity?: boolean;
  /** 選んだ直後に出す、その地域で受けられる内容 */
  replyFor: (prefecture: string) => string;
  onSave: (prefecture: string, city: string) => Promise<void> | void;
}) {
  const [picked, setPicked] = useState(initial);
  const [more, setMore] = useState(false);
  const [city, setCity] = useState('');
  const [citySent, setCitySent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (prefecture: string, nextCity: string) => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onSave(prefecture, nextCity);
      setPicked(prefecture);
      setCitySent(Boolean(nextCity));
    } catch {
      setError('送れませんでした。もう一度押してください。診断結果には影響ありません。');
    } finally {
      setSaving(false);
    }
  };

  const chip = 'min-h-12 min-w-0 rounded-lg border border-slate-400 bg-white px-1 text-base font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-800 disabled:opacity-50';
  return (
    <section aria-label={question} className="min-w-0 rounded-xl border border-slate-300 bg-white p-4 text-left text-slate-900 sm:p-5">
      {!picked ? (
        <>
          <p className="text-base font-bold leading-7">{question}</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">{note}</p>
          {!more ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {NEAR.map((name) => <button key={name} type="button" disabled={saving} onClick={() => save(name, '')} className={chip}>{name}</button>)}
              <button type="button" disabled={saving} onClick={() => setMore(true)} className={`${chip} col-span-3`}>ほかの都道府県</button>
            </div>
          ) : (
            <>
              <select autoFocus aria-label="都道府県" defaultValue="" disabled={saving} onChange={(e) => { if (e.target.value) save(e.target.value, ''); }} className="mt-3 min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base">
                <option value="">都道府県を選ぶ</option>
                {OTHERS.map((name) => <option key={name}>{name}</option>)}
              </select>
              <button type="button" disabled={saving} onClick={() => setMore(false)} className="mt-2 min-h-11 text-sm text-slate-700 underline underline-offset-4">大阪府などの一覧に戻る</button>
            </>
          )}
        </>
      ) : (
        <>
          <p role="status" className="text-base font-bold leading-7">{replyFor(picked)}</p>
          {withCity && !citySent && (
            <form className="mt-3" style={{ border: 0, padding: 0, background: 'none', boxShadow: 'none' }} onSubmit={(e) => { e.preventDefault(); if (city.trim()) save(picked, city.trim()); }}>
              <label htmlFor="area-city" className="text-sm leading-6 text-slate-700">市区町村も分かると、ご相談の時に話が早くなります（任意）</label>
              <div className="mt-2 flex gap-2">
                <input id="area-city" value={city} maxLength={30} autoComplete="address-level2" placeholder="例：堺市北区" onChange={(e) => setCity(e.target.value)} className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-400 bg-white px-3 text-base" />
                <button type="submit" disabled={saving || !city.trim()} className="min-h-12 shrink-0 rounded-lg bg-slate-800 px-5 text-base font-bold text-white disabled:bg-slate-300">伝える</button>
              </div>
            </form>
          )}
          {withCity && citySent && <p role="status" className="mt-1 text-sm leading-6 text-slate-700">{city.trim()}まで伺いました。ありがとうございます。</p>}
          <button type="button" disabled={saving} onClick={() => { setPicked(''); setMore(false); setCity(''); setCitySent(false); }} className="mt-2 min-h-11 text-sm text-slate-700 underline underline-offset-4">地域を選び直す</button>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm leading-6 text-red-800">{error}</p>}
    </section>
  );
}
