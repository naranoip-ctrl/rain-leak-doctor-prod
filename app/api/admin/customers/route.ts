/**
 * app/api/admin/customers/route.ts
 * 顧客名簿(3サイト共通): 名簿の人と、どのサイトに何件の受付があるかを返す
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { assign, keysOf } from '@/lib/admin/people';
import { inOrder, loadReceptions, readAll, rememberRemoved } from '@/lib/admin/receptions';

export async function GET() {
  try {
    const [rows, { receptions, failed }] = await Promise.all([readAll('customers'), loadReceptions()]);
    const assigned = assign(rows, receptions);
    const customers = rows.map((c) => {
      const mine = assigned.get(c.id) || [];
      const sites: Record<string, number> = {};
      for (const r of mine) sites[r.site] = (sites[r.site] || 0) + 1;
      return {
        id: c.id,
        name: c.name || '',
        email: c.email || '',
        phone: c.phone || '',
        address: c.address || '',
        buildingAge: c.building_age || '',
        lineUserId: c.line_user_id,
        followUpStatus: c.follow_up_status || 'new',
        nextAction: c.next_action,
        nextActionDate: c.next_action_date,
        sites,
        lastActivity: mine[0]?.createdAt || c.created_at,
        createdAt: c.created_at,
      };
    }).sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime());
    return NextResponse.json({ customers, failed });
  } catch (error) {
    console.error('[顧客名簿] 取得に失敗:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'データの取得に失敗しました' }, { status: 500 });
  }
}

/** 名簿から1人消す。診断の受付そのものは消えない */
export async function DELETE(request: NextRequest) {
  // 取り込みや、ほかの人を消す処理と重ならないよう順番に行う
  return inOrder(() => remove(request));
}

async function remove(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const id = String(body?.id ?? '');
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: '入力が正しくありません' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  try {
    const { data: person, error } = await supabase.from('customers').select('phone, email').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (person) await rememberRemoved(keysOf(person));
  } catch (e) {
    console.error('[顧客名簿] 削除の準備に失敗:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '消せませんでした。もう一度お試しください' }, { status: 500 });
  }
  const jobs = [
    () => supabase.from('appointments').update({ customer_id: null }).eq('customer_id', id),
    () => supabase.from('contacts').update({ customer_id: null }).eq('customer_id', id),
    () => supabase.from('follow_up_notes').delete().eq('customer_id', id),
    () => supabase.from('customers').delete().eq('id', id),
  ];
  for (const job of jobs) {
    const { error } = await job();
    if (error) {
      console.error('[顧客名簿] 削除に失敗:', error.message);
      return NextResponse.json({ error: '途中で失敗しました。もう一度お試しください' }, { status: 500 });
    }
  }
  return NextResponse.json({ success: true });
}
