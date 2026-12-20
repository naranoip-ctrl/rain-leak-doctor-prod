/**
 * app/api/admin/inbox/route.ts
 * 受付一覧: 診断の内容・連絡先・写真・PDFをまとめて返す(ログイン確認は middleware.ts)
 */
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { storedObject } from '@/lib/supabase/signed-url';

export async function GET() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('diagnosis_sessions')
    .select('id, created_at, customer_name, customer_phone, customer_email, customer_address, building_age, damage_locations, damage_description, severity_score, estimated_cost_min, estimated_cost_max, first_aid_cost, insurance_likelihood, recommended_plan, image_urls, pdf_url, secret_code, status, admin_status, intake')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) {
    console.error('[受付一覧] 取得に失敗:', error.message);
    return NextResponse.json({ error: 'データの取得に失敗しました' }, { status: 500 });
  }

  // 1時間だけ開けるURLをまとめて作る
  const signed = new Map<string, string>();
  const urls = data.flatMap((d) => [...(d.image_urls || []), d.pdf_url].filter(Boolean) as string[]);
  for (const bucket of ['images', 'pdfs']) {
    const paths = [...new Set(urls.map(storedObject).filter((o) => o?.bucket === bucket).map((o) => o!.path))];
    if (paths.length === 0) continue;
    const { data: links, error: signError } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
    if (signError) console.error('[受付一覧] 署名に失敗:', bucket, signError.message);
    for (const link of links || []) if (link.path && link.signedUrl) signed.set(`${bucket}/${link.path}`, link.signedUrl);
  }
  const open = (url: string) => {
    const object = storedObject(url);
    return object ? signed.get(`${object.bucket}/${object.path}`) : url;
  };

  return NextResponse.json({
    records: data.map((d) => ({
      ...d,
      image_urls: (d.image_urls || []).map(open).filter(Boolean),
      pdf_url: d.pdf_url ? open(d.pdf_url) || null : null,
    })),
  });
}
