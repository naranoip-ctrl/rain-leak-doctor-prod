'use client';

// 診断の送信前に「連絡がほしいか」を聞く(任意)。電話・メールを選んだ時だけ入力欄を出す。
export type Wish = '' | 'phone' | 'email' | 'none';

export function contactWishError(wish: Wish, phone: string, email: string): string {
  if (wish === 'phone' && phone.replace(/\D/g, '').length < 10) return '電話でのご連絡をご希望の場合は、電話番号を入力してください。';
  if (wish === 'email' && !/^\S+@\S+\.\S+$/.test(email.trim())) return 'メールでのご連絡をご希望の場合は、メールアドレスを入力してください。';
  return '';
}

export default function ContactWish({ value, onChange, phone, onPhoneChange, email, onEmailChange }: {
  value: Wish; onChange: (v: Wish) => void;
  phone: string; onPhoneChange: (v: string) => void;
  email: string; onEmailChange: (v: string) => void;
}) {
  const options: [Wish, string][] = [['phone', '電話がほしい'], ['email', 'メールがほしい'], ['none', '連絡は不要']];
  const field = 'mt-3 min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900';
  return (
    <fieldset className="my-5 min-w-0 text-left">
      <legend className="text-base font-bold text-slate-800">当社からの連絡を希望しますか？（任意）</legend>
      <p className="mt-1 text-sm leading-6 text-slate-700">ご希望の方にだけご連絡します。入力いただいた連絡先は、そのご連絡に使います。</p>
      <div className="mt-2 grid grid-cols-[1fr_1.15fr_1fr] gap-1.5">
        {options.map(([key, label]) => (
          <label key={key} style={value === key ? { backgroundColor: '#1e293b', borderColor: '#1e293b', color: '#fff' } : undefined} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border px-0.5 text-center text-[13px] font-bold leading-5 sm:text-sm ${value === key ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-800'} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-slate-800`}>
            <input type="radio" name="contactWish" value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {value === 'phone' && <input type="tel" autoComplete="tel" aria-label="ご連絡先の電話番号" placeholder="電話番号" value={phone} onChange={(e) => onPhoneChange(e.target.value)} className={field} />}
      {value === 'email' && <input type="email" autoComplete="email" aria-label="ご連絡先のメールアドレス" placeholder="メールアドレス" value={email} onChange={(e) => onEmailChange(e.target.value)} className={field} />}
    </fieldset>
  );
}
