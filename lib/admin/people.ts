/**
 * lib/admin/people.ts
 * 顧客名簿: 3サイトの受付から「同じ人」をまとめるための計算だけを置く(データベースには触らない)
 */
import type { SiteKey } from '@/lib/admin/inbox-records';

export type Reception = {
  kind: 'diagnosis' | 'contact' | 'appointment' | 'callback';
  site: SiteKey;
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  text: string;
  status: string;
};
export type Person = { id: string; name: string | null; phone: string | null; email: string | null; address: string | null };
export type Blanks = Partial<Record<'name' | 'phone' | 'email' | 'address', string>>;
/** 名簿から消した人の控え。連絡先そのものは残さず、照合用の文字列(hash)だけを持つ */
export type Removed = { key: string; at: string };

/** 日本時間の表示がずれないよう、時差の付いていない日時はUTCとしてそろえる */
export const toIso = (value: string) =>
  new Date(/[zZ]|[+-]\d{2}(?::?\d{2})?$/.test(value) && /\d[T ]\d/.test(value) ? value : `${value.replace(' ', 'T')}Z`).toISOString();

/** 全角・ハイフン・国番号の違いをそろえる。桁が足りない番号は、別の人どうしを結びつけないよう使わない */
export function phoneKey(value?: string | null): string {
  const digits = (value || '').normalize('NFKC').replace(/\D/g, '').replace(/^81(?=\d{9,10}$)/, '0');
  return digits.length >= 10 ? digits : '';
}
export const emailKey = (value?: string | null) => {
  const email = (value || '').normalize('NFKC').trim().toLowerCase();
  return email.includes('@') ? email : '';
};
export const keysOf = (p: { phone?: string | null; email?: string | null }) => [phoneKey(p.phone), emailKey(p.email)].filter(Boolean);

type Contactable = { phone?: string | null; email?: string | null };

/** 電話が同じ人を先に探し、いなければメールが同じ人 */
function find<T extends Contactable>(people: T[], r: Reception): T | undefined {
  const phone = phoneKey(r.phone);
  const email = emailKey(r.email);
  return (phone && people.find((p) => phoneKey(p.phone) === phone)) || (email && people.find((p) => emailKey(p.email) === email)) || undefined;
}

/** 受付を名簿の人に割り当てる。1つの受付は必ず1人だけのものにする(取り込みと同じ決め方) */
export function assign<T extends Contactable & { id: string }>(people: T[], receptions: Reception[]): Map<string, Reception[]> {
  const result = new Map<string, Reception[]>();
  for (const r of receptions) {
    const person = find(people, r);
    if (person) result.set(person.id, [...(result.get(person.id) || []), r]);
  }
  return result;
}

/**
 * 名簿に足す人と、空欄を埋める人を決める。すでに書いてある内容は変えない。
 * 名簿から消した人は、消したあとに新しい受付があった時だけ戻す。
 */
export function planRoster(customers: Person[], receptions: Reception[], removed: Removed[], hash: (key: string) => string) {
  const removedAt = new Map<string, string>();
  for (const x of removed) if (x.at > (removedAt.get(x.key) || '')) removedAt.set(x.key, x.at);

  type Entry = Person & { isNew?: boolean; createdAt?: string; blanks: Blanks };
  const people: Entry[] = customers.map((c) => ({ ...c, blanks: {} }));
  for (const r of [...receptions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const keys = keysOf(r);
    if (keys.length === 0) continue;
    let person = find(people, r);
    if (!person) {
      if (keys.some((key) => (removedAt.get(hash(key)) || '') >= r.createdAt)) continue;
      person = { id: '', name: '', phone: '', email: '', address: '', isNew: true, createdAt: r.createdAt, blanks: {} };
      people.push(person);
    }
    for (const field of ['name', 'phone', 'email', 'address'] as const) {
      const value = r[field].trim();
      if (value && !person[field]) {
        person[field] = value;
        person.blanks[field] = value;
      }
    }
  }
  return {
    create: people.filter((p) => p.isNew).map((p) => ({ name: p.name || '', phone: p.phone || null, email: p.email || null, address: p.address || null, created_at: p.createdAt! })),
    fill: people.filter((p) => !p.isNew && Object.keys(p.blanks).length > 0).map((p) => ({ id: p.id, blanks: p.blanks })),
  };
}
