/**
 * app/api/webhook/line/route.ts
 * LINE Webhookエンドポイント
 * 
 * ※ このファイルは既存のまま変更なし
 * ※ 4桁合言葉 → PDF URL返信の仕組みはそのまま維持
 * 
 * サーバーサイドで実行 → supabaseAdmin を server.ts からインポート
 */
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { signStoredUrl } from '@/lib/supabase/signed-url';
import { allow, HOUR, TOO_MANY } from '@/lib/rate-limit';

const LINE_CHANNEL_SECRET = process.env.LINE_CHANNEL_SECRET!;
const LINE_CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN!;

/**
 * LINE署名を検証
 */
function validateLineSignature(body: string, signature: string): boolean {
  const hash = crypto
    .createHmac('SHA256', LINE_CHANNEL_SECRET)
    .update(body)
    .digest('base64');
  return hash === signature;
}

/**
 * LINEにメッセージを送信
 */
async function sendLineMessage(replyToken: string, messages: any[]) {
  const response = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ replyToken, messages }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('LINE API Error:', errorText);
    throw new Error('Failed to send LINE message');
  }

  return response.json();
}

/**
 * 全角数字を半角数字に変換
 */
function toHalfWidth(str: string): string {
  return str.replace(/[０-９]/g, (s) => {
    return String.fromCharCode(s.charCodeAt(0) - 0xfee0);
  });
}

/**
 * 自動返信の対象か判定する: 4桁の数字、または電話番号の形(数字とハイフンのみ・10〜13文字)
 */
function looksLikeCodeOrPhone(text: string): boolean {
  const s = toHalfWidth(text.trim());
  return /^\d{4}$/.test(s) || /^0[0-9-]{9,12}$/.test(s);
}

/**
 * 4桁の合言葉を検索（全角・半角対応）
 */
async function findSessionBySecretCode(code: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const normalizedCode = toHalfWidth(code.trim());

  if (!/^\d{4}$/.test(normalizedCode)) return null;

  // 4桁の合言葉だけで検索
  const { data, error } = await supabaseAdmin
    .from('diagnosis_sessions')
    .select('*')
    .eq('secret_code', normalizedCode)
    .eq('is_active', true)
    .single();

  // 電話番号での検索は、他人の番号を送るだけで氏名とPDFが届いてしまうため行わない
  if (error || !data) {
    return null;
  }

  // 有効期限をチェック
  // expires_at は timezone なしの UTC で保存されている。サーバーが日本時間だと9時間ずれて
  // 期限切れ扱いになるため、時差表記がなければ UTC として読む
  const raw = String(data.expires_at);
  const expiresAt = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : raw + 'Z');
  if (expiresAt < new Date()) {
    return null;
  }

  return data;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('x-line-signature');

    if (!signature) {
      return NextResponse.json({ error: 'No signature' }, { status: 400 });
    }

    if (!validateLineSignature(body, signature)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
    }

    const data = JSON.parse(body);
    const events = data.events || [];
    const supabaseAdmin = getSupabaseAdmin();

    for (const event of events) {
      if (event.type === 'message' && event.message.type === 'text') {
        const userMessage = event.message.text;
        const replyToken = event.replyToken;

        // 合言葉(4桁)か電話番号らしい文字列のときだけ自動返信する。
        // それ以外の普通の会話には返信しない(担当者とのやり取りの邪魔をしない)
        if (!looksLikeCodeOrPhone(userMessage)) {
          continue;
        }

        // 4桁の総当たりを防ぐ: 同じ人からの照会は1時間20回まで(解析待ちの再送には十分な回数)
        const sender = event.source?.userId || 'unknown';
        if (!allow(`line:${sender}`, 20, HOUR)) {
          await sendLineMessage(replyToken, [{ type: 'text', text: TOO_MANY }]);
          continue;
        }

        const session = await findSessionBySecretCode(userMessage);

        if (!session) {
          await sendLineMessage(replyToken, [
            {
              type: 'text',
              text: '合言葉が見つかりませんでした。\n\n正しい4桁の合言葉を入力してください。\n\n※合言葉は診断完了後に発行されます。\n※有効期限は24時間です。',
            },
          ]);
          continue;
        }

        if (session.retry_count >= 5) {
          await sendLineMessage(replyToken, [
            {
              type: 'text',
              text: 'リトライ回数の上限に達しました。\n\n新しい診断を実施してください。',
            },
          ]);
          continue;
        }

        // PDF URLを送信
        const pdfLink = session.pdf_url ? await signStoredUrl(session.pdf_url, 7 * 24 * 3600) : null;
        if (pdfLink) {
          const isNotApplicable = session.insurance_likelihood === 'none';

          let messageText = `【診断結果レポート】\n\n`;
          messageText += `お名前: ${session.customer_name} 様\n`;
          messageText += `重症度: ${session.severity_score}/10\n\n`;

          if (!isNotApplicable) {
            if (session.first_aid_cost) {
              messageText += `応急処置の目安: ¥${Number(session.first_aid_cost).toLocaleString()}\n`;
            }
            if (session.estimated_cost_min && session.estimated_cost_max) {
              messageText += `本復旧の目安: ¥${Number(session.estimated_cost_min).toLocaleString()} 〜 ¥${Number(session.estimated_cost_max).toLocaleString()}\n\n`;
            }
            messageText += `詳細なレポートは以下のPDFをご確認ください。`;
          } else {
            messageText += `該当なし: 建物の損傷や雨漏りの痕跡が確認できませんでした。\n\n`;
            messageText += `適切な画像をアップロードして、再度診断を実施してください。`;
          }

          await sendLineMessage(replyToken, [
            { type: 'text', text: messageText },
            { type: 'text', text: pdfLink },
          ]);

          // 回数はPDFを渡せた時だけ数える(解析待ちの再送で上限に達しないように)
          const { error: countError } = await supabaseAdmin
            .from('diagnosis_sessions')
            .update({ retry_count: session.retry_count + 1 })
            .eq('id', session.id)
            .eq('retry_count', session.retry_count);
          if (countError) console.error('[LINE] 回数の記録に失敗:', countError.message);
        } else {
          // 【修正】status='processing'の場合はAI解析中のメッセージを返す
          if (session.status === 'processing') {
            await sendLineMessage(replyToken, [
              {
                type: 'text',
                text: 'AIによる解析がまだ完了していません。\n\n約15〜30秒後にもう一度合言葉を送信してください。\n\n解析が完了次第、PDFレポートをお送りします。',
              },
            ]);
          } else if (session.status === 'pdf_failed' || session.status === 'completed') {
            // 解析は完了しているがPDFが生成できていない（再発行が必要）
            await sendLineMessage(replyToken, [
              {
                type: 'text',
                text:
                  '申し訳ございません。\nPDFレポートの生成に失敗しました。\n\nこのままお返事いただければ、担当者よりPDFを直接お送りいたします。\n\nまたはお電話 0120-410-654 までご連絡ください。',
              },
            ]);
          } else if (session.status === 'error') {
            await sendLineMessage(replyToken, [
              {
                type: 'text',
                text:
                  'AI診断中にエラーが発生しました。\n\nお手数ですが、もう一度診断をやり直してください。\n\nご不便をおかけし申し訳ございません。',
              },
            ]);
          } else {
            await sendLineMessage(replyToken, [
              {
                type: 'text',
                text: 'PDFレポートの生成中です。しばらくお待ちください。',
              },
            ]);
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('LINE Webhook Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
