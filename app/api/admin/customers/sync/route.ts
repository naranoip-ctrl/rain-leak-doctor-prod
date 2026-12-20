/**
 * app/api/admin/customers/sync/route.ts
 * 3サイトの受付から、名簿にまだいない人を足し、空欄を埋める。名簿を開くたびに画面から呼ばれる
 */
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { planRoster, type Person } from '@/lib/admin/people';
import { hashKey, inOrder, loadReceptions, readAll, readRemoved } from '@/lib/admin/receptions';

async function sync() {
  const supabase = getSupabaseAdmin();
  const [{ receptions, failed }, customers, removed] = await Promise.all([
    loadReceptions(),
    readAll('customers', 'id, name, phone, email, address') as Promise<Person[]>,
    readRemoved(),
  ]);
  const plan = planRoster(customers, receptions, removed, hashKey);

  if (plan.create.length > 0) {
    const { error } = await supabase.from('customers').insert(plan.create.map((p) => ({ ...p, status: '未対応', follow_up_status: 'new' })));
    if (error) throw new Error(error.message);
  }
  let updated = 0;
  for (const { id, blanks } of plan.fill) {
    const { error } = await supabase.from('customers').update(blanks).eq('id', id);
    if (error) throw new Error(error.message);
    updated++;
  }
  return { created: plan.create.length, updated, failed };
}

export async function POST() {
  try {
    return NextResponse.json(await inOrder(sync));
  } catch (error) {
    console.error('[顧客名簿] 取り込みに失敗:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: '新しい受付を名簿に取り込めませんでした' }, { status: 500 });
  }
}
