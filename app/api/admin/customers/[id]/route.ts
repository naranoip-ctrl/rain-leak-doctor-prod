/**
 * app/api/admin/customers/[id]/route.ts
 * 顧客1人の内容(3サイトの受付の履歴つき)と、対応の状況・メモの保存
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { assign } from '@/lib/admin/people';
import { loadReceptions, readAll } from '@/lib/admin/receptions';

const TITLES = { diagnosis: 'AI診断', contact: 'お問い合わせ', appointment: '現地調査の予約', callback: '電話の予約' };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = getSupabaseAdmin();
    const [{ data: c, error }, { data: notes, error: notesError }, { receptions, failed }, people] = await Promise.all([
      supabase.from('customers').select('*').eq('id', id).maybeSingle(),
      supabase.from('follow_up_notes').select('id, note, created_at').eq('customer_id', id),
      loadReceptions(),
      readAll('customers', 'id, phone, email'),
    ]);
    if (error || notesError) throw new Error((error || notesError)!.message);
    if (!c) return NextResponse.json({ error: '顧客が見つかりません' }, { status: 404 });

    const mine = assign(people, receptions).get(c.id) || [];
    const sites: Record<string, number> = {};
    for (const r of mine) sites[r.site] = (sites[r.site] || 0) + 1;
    const timeline = [
      ...mine.map((r) => ({ type: r.kind, site: r.site, id: r.id, title: TITLES[r.kind], description: r.text, status: r.status, createdAt: r.createdAt })),
      ...(notes || []).map((n) => ({ type: 'note', id: n.id, title: '対応メモ', description: n.note || '', createdAt: new Date(n.created_at).toISOString() })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({
      customer: {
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
      },
      timeline,
      failed,
    });
  } catch (error) {
    console.error('[顧客名簿] 詳細の取得に失敗:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'データの取得に失敗しました' }, { status: 500 });
  }
}

// フォローアップ更新
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await params;
    const body = await request.json();
    const supabase = getSupabaseAdmin();

    if (body.action === 'updateFollowUp') {
      const { error } = await supabase
        .from('customers')
        .update({
          follow_up_status: body.status,
          next_action: body.nextAction || null,
          next_action_date: body.nextActionDate || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', customerId);

      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (body.action === 'addNote') {
      const { error } = await supabase
        .from('follow_up_notes')
        .insert({
          customer_id: customerId,
          note: body.note,
          created_by: '管理者',
        });

      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: '不正なアクション' }, { status: 400 });
  } catch (error) {
    console.error('Customer update API error:', error);
    return NextResponse.json({ error: '更新に失敗しました' }, { status: 500 });
  }
}
