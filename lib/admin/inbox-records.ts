/**
 * lib/admin/inbox-records.ts
 * 3サイト(雨漏り・退去修繕・見積チェック)の受付を、受付一覧で見る同じ形にそろえる
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ContactWish, InboxRecord } from '@/components/AdminInbox';

export const SITES = { amamori: '雨漏り', rescue48: '退去修繕', mitsumori: '見積チェック' } as const;
export type SiteKey = keyof typeof SITES;

// ─── 雨漏りドクター ───

const INSURANCE: Record<string, string> = { high: '高い', medium: '中くらい', low: '低い', none: 'なし' };
const yen = (n?: number | null) => `${(n || 0).toLocaleString('ja-JP')}円`;
const filled = (value?: string | null) => (value && value !== '未入力' && value !== '匿名希望' ? value : '');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromAmamori(d: any): InboxRecord {
  const intake = d.intake || {};
  const score = d.severity_score || 0;
  const done = d.status === 'completed' || d.status === 'pdf_failed' || !d.status;
  const wish: ContactWish = intake.contactWish || (intake.requestType === '現地点検' ? 'visit' : null);
  return {
    id: `amamori:${d.id}`,
    site: SITES.amamori,
    siteKey: 'amamori',
    createdAt: d.created_at,
    name: filled(d.customer_name),
    phone: filled(d.customer_phone),
    email: d.customer_email || '',
    address: [intake.prefecture, intake.city, d.customer_address].filter(Boolean).join(' '),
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

// ─── 退去修繕 Rescue48 ───

const RISK = { HIGH: ["高リスク", "high"], MEDIUM: ["中リスク", "mid"], LOW: ["低リスク", "low"] } as const;
const SEVERITY: Record<string, string> = { high: "大きい", medium: "中くらい", low: "小さい" };
const yesNo = (value?: string) => (!value ? "" : ["yes", "indoor"].includes(value) ? "あり" : ["no", "none"].includes(value) ? "なし" : value);
const RESIDENCE_YEARS: Record<string, string> = { "1": "1年未満", "3": "1〜3年", "5": "3〜5年", "6": "5年以上" };
const isPdf = (url: string) => /\.pdf(\?|$)/i.test(url);

function fromRescue(d: any): InboxRecord {
  const risk = RISK[String(d.risk_level || "").toUpperCase() as keyof typeof RISK];
  const ai = d.ai_analysis_result && typeof d.ai_analysis_result === "object" ? d.ai_analysis_result : {};
  const estimates: string[] = d.estimate_photos || [];
  const concerns = Array.isArray(d.concerns) ? d.concerns.join("、") : "";
  return {
    id: `rescue48:${d.id}`,
    site: SITES.rescue48,
    siteKey: 'rescue48',
    createdAt: d.created_at,
    name: d.user_name || d.userName || "",
    phone: d.user_phone || "",
    email: d.user_email || d.userEmail || "",
    address: d.prefecture || "",
    wish: d.contact_wish || null,
    status: d.admin_status || "未対応",
    title: concerns || d.damage_description || "退去費用の診断",
    amount: `${(d.estimated_min || 0).toLocaleString()}円〜${(d.estimated_max || 0).toLocaleString()}円`,
    level: risk ? { label: risk[0], tone: risk[1] } : undefined,
    photos: [...(d.photos || []), ...estimates.filter((u) => !isPdf(u))],
    pdfs: estimates.filter(isPdf).map((url, i) => ({ label: `見積書・請求書PDF ${i + 1}`, url })),
    result: [
      ["AIの見立て", ai.overallAssessment || ""],
      ["見つかった損傷", (Array.isArray(ai.damages) ? ai.damages : []).map((x: any) =>
        [x.type, x.location, SEVERITY[x.severity] || x.severity, x.description].filter(Boolean).join("／")).join("\n")],
    ],
    answers: [
      ["気になる箇所", concerns],
      ["状況の説明", d.damage_description || ""],
      ["傷の大きさ", d.damage_size || ""],
      ["箇所の数", d.damage_count || ""],
      ["原因", d.damage_cause || ""],
      ["今の状況", d.user_state || ""],
      ["居住年数", RESIDENCE_YEARS[d.residence_years] || ""],
      ["退去予定日", d.move_out_date || ""],
      ["ペット", yesNo(d.pet)],
      ["喫煙", yesNo(d.smoking)],
    ],
  };
}

// ─── 見積チェックAI ───

// estimates は列が多く、診断時期で ui_result の形も違うため、ここで見やすい形にそろえる
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Estimate = any;

const yenOf = (n: unknown) => `${Math.round(Number(n)).toLocaleString('ja-JP')}円`;
const noteField = (e: Estimate, label: string): string =>
  String(e.user_note || '').split('\n').find((line) => line.startsWith(`${label}: `))?.slice(label.length + 2) || '';
const getName = (e: Estimate): string => e.customer_name || e.delivery_name || '';
const getPhone = (e: Estimate): string => e.customer_phone || noteField(e, '電話番号');
const getEmail = (e: Estimate): string => e.customer_email || e.delivery_email || e.contact_email || '';
const reportUrl = (id: string) => `https://third-place-ai.jp/r/${id}`;
const OPS_LABEL: Record<string, string> = { done: '完了', closed: '完了' };
const getStatus = (e: Estimate): string => e.admin_status || OPS_LABEL[e.ops_status] || '未対応';

function getWish(e: Estimate): ContactWish {
  const wish = e.intake_metadata?.diagnosis_inputs?.contact_wish;
  if (wish === 'phone' || wish === 'email' || wish === 'none') return wish;
  // 相談フォームから名前と連絡先を送った人
  return e.customer_name && e.contact_confirmed_at && e.contact_pref === 'email' ? 'email' : null;
}

function getScore(e: Estimate): { score?: number; label: string; level: string } {
  const ui = e.ui_result || {};
  return { score: ui.risk?.score ?? ui.riskScore, label: ui.risk?.label || ui.riskLabel || '', level: ui.risk?.level || ui.riskLevel || '' };
}

function fromMitsumori(e: Estimate): InboxRecord {
  const ui = e.ui_result || {};
  const deep = e.deep_result || {};
  const inputs = e.intake_metadata?.diagnosis_inputs || {};
  const { score, label, level } = getScore(e);
  const min = ui.price?.market_min ?? ui.price?.marketMin;
  const max = ui.price?.market_max ?? ui.price?.marketMax;
  const total = e.original_estimate_amount || ui.price?.estimate_total || ui.price?.estimateTotal;
  const prefecture = inputs.prefecture || (['未指定', '未入力'].includes(e.postal_code) ? '' : e.postal_code) || '';
  const pdfs: string[] = e.pdf_urls || [];
  const failed = e.diagnosis_status === 'failed';
  return {
    id: `mitsumori:${e.id}`,
    site: SITES.mitsumori,
    siteKey: 'mitsumori',
    createdAt: e.created_at,
    name: getName(e),
    phone: getPhone(e),
    email: getEmail(e),
    address: `${prefecture}${inputs.city || ''}`,
    wish: getWish(e),
    status: getStatus(e),
    title: `${e.category || e.issue_type || '見積診断'}${failed ? '（診断に失敗）' : ''}`,
    amount: total ? `見積額 ${yenOf(total)}` : undefined,
    level: score != null || label
      ? { label: [label, score != null ? `リスク ${score}/100` : ''].filter(Boolean).join('・'), tone: level === 'high' ? 'high' : level === 'medium' ? 'mid' : level === 'low' ? 'low' : 'plain' }
      : undefined,
    photos: e.image_urls || [],
    pdfs: pdfs.map((url, i) => ({ label: `見積書PDF ${i + 1}`, url })),
    result: [
      ['まとめ', ui.summary || ''],
      ['相場の目安', max ? `${yenOf(min || 0)}〜${yenOf(max)}` : ''],
      ['価格の評価', ui.fairness?.label || ''],
      ['緊急度', ui.urgency?.label || ''],
      ['再発の可能性', ui.recurrence?.label || ''],
      ...(Array.isArray(ui.cards) ? ui.cards : []).map((c: Estimate): [string, string] => [c.title || '補足', (c.items || []).map((x: string) => `・${x}`).join('\n')]),
      ['詳しい説明', ui.detail_text || ui.detailText || ''],
      ['詳細分析の結論', deep.overallVerdict || ''],
      ['詳細分析の懸念点', (deep.concerns || []).map((c: Estimate) => `・${c.title}：${c.detail}`).join('\n')],
      ['削減の目安', deep.estimatedSavings > 0 ? yenOf(deep.estimatedSavings) : ''],
      ['失敗の理由', failed ? e.failure_message || '詳細なし' : ''],
    ],
    answers: [
      ['築年数', inputs.building_age || noteField(e, '築年数')],
      ['相見積もり', inputs.competing_quotes || noteField(e, '相見積もり')],
      ['金額の感じ方（診断前）', inputs.price_feeling_before || ''],
      ['金額の感じ方（診断後）', inputs.price_feeling_after || ''],
      ['居住年数', noteField(e, '居住年数')],
      ['請求項目', noteField(e, '請求項目')],
      ['レポートの受け取り', e.contact_pref === 'line' ? 'LINE' : e.contact_pref === 'email' ? 'メール' : ''],
      ['LINE', e.line_user_id ? '連携済み' : ''],
      ['LINEの合言葉', e.secret_code || ''],
    ],
    searchText: e.run_id || '',
  };
}

export function toRecords(data: Record<SiteKey, any[]>): InboxRecord[] {
  const time = (value: string) => new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();
  return [...data.amamori.map(fromAmamori), ...data.rescue48.map(fromRescue), ...data.mitsumori.map(fromMitsumori)]
    .sort((a, b) => time(b.createdAt) - time(a.createdAt));
}
