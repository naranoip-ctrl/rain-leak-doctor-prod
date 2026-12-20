/**
 * app/api/diagnosis/route.ts
 * AI雨漏り診断APIエンドポイント
 * 
 * 【修正版】即時レスポンス＋バックグラウンド処理
 * 
 * フロー:
 * 1. 4桁の合言葉を即座に生成
 * 2. DBにstatus='processing'で仮保存
 * 3. セッションIDと合言葉を即座に返却（1-2秒以内）
 * 4. after() を使用してバックグラウンドでAI診断→PDF生成→DB更新を実行
 * 
 * ※ Next.js 15の after() APIを使用
 *    Vercelのサーバーレス関数でレスポンス返却後にバックグラウンド処理を実行できる
 */
import { NextRequest, NextResponse, after } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { generateUniqueSecretCode } from '@/lib/supabase/secret-code';
import { performAIDiagnosis } from '@/lib/openai/diagnosis';
import { generatePDF } from '@/lib/pdf/generator';
import { syncCustomer } from '@/lib/supabase/customer-sync';
import { notifyNewDiagnosis } from '@/lib/email/notification';
import { signStoredUrls, storedObject } from '@/lib/supabase/signed-url';
import { allow, clientIp, HOUR, TOO_MANY } from '@/lib/rate-limit';

// Vercel Serverless Functionsの最大実行時間を60秒に設定（Proプラン以上で有効）
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerBuildingAge,
      imageUrls,
      // 新規項目（任意・匿名可。一次判定の文脈・導線分岐・管理通知に使用）
      leakSituation,
      prefecture,
      hasQuote,
      requestType,
      contactWish,
    } = body;

    // バリデーション（写真1〜3枚で受付。連絡先・属性は任意・匿名可）
    // 「ちょうど3枚」必須は離脱要因(GA: form_start 11→submit 0)のため緩和。
    if (!Array.isArray(imageUrls) || imageUrls.length === 0) {
      return NextResponse.json(
        { error: '写真がアップロードされていません。' },
        { status: 400 }
      );
    }

    if (imageUrls.length > 3) {
      return NextResponse.json(
        { error: '写真は3枚以内でアップロードしてください。' },
        { status: 400 }
      );
    }

    // このサイトの受付で保存した写真だけを扱う(外部のURLをサーバーに読みに行かせない)
    if (!imageUrls.every((url) => storedObject(url)?.bucket === 'images')) {
      return NextResponse.json({ error: '写真をもう一度選択してください。' }, { status: 400 });
    }

    // AI診断は費用がかかるため回数に上限を設ける
    if (!allow(`diagnosis:${clientIp(request)}`, 10, HOUR) || !allow('diagnosis:all', 100, 24 * HOUR)) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    // 匿名送信に備えた安全な既定値（DBの NOT NULL / PDF・通知の表示崩れを防ぐ）
    const safeName = (customerName && String(customerName).trim()) || '匿名希望';
    const safePhone = (customerPhone && String(customerPhone).trim()) || '未入力';

    // 入力内容(管理画面の受付一覧で見る)。想定外の長さや種類の値は保存しない
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const wish = ['phone', 'email', 'none'].includes(contactWish) ? (contactWish as string) : null;
    const intake = {
      leakSituation: text(leakSituation, 2000),
      prefecture: text(prefecture, 10),
      hasQuote: text(hasQuote, 30),
      requestType: text(requestType, 30),
      contactWish: wish,
    };
    const wishLabel = wish && { phone: '電話での連絡を希望', email: 'メールでの連絡を希望', none: '連絡は不要' }[wish];

    // 1. 4桁の合言葉を即座に生成
    const secretCode = await generateUniqueSecretCode();

    // 2. 有効期限を設定（24時間後）
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    // 3. DBにstatus='processing'で仮保存
    const supabaseAdmin = getSupabaseAdmin();
    const { data: session, error: insertError } = await supabaseAdmin
      .from('diagnosis_sessions')
      .insert({
        secret_code: secretCode,
        customer_name: safeName,
        customer_phone: safePhone,
        customer_email: customerEmail || null,
        customer_address: customerAddress || null,
        building_age: customerBuildingAge || null,
        image_urls: imageUrls,
        intake,
        expires_at: expiresAt.toISOString(),
        // 仮の値（バックグラウンド処理で更新される）
        damage_locations: '診断中...',
        damage_description: '診断中...',
        severity_score: 0,
        estimated_cost_min: 0,
        estimated_cost_max: 0,
        first_aid_cost: 0,
        insurance_likelihood: 'low',
        recommended_plan: '診断中...',
        status: 'processing',
      })
      .select()
      .single();

    if (insertError) {
      console.error('Error inserting diagnosis session:', insertError);
      return NextResponse.json(
        { error: '診断結果の保存に失敗しました。' },
        { status: 500 }
      );
    }

    // 4. after() を使用してバックグラウンド処理を実行
    //    レスポンス返却後にVercelが処理を継続する
    after(async () => {
      console.log(`[バックグラウンド処理開始] Session: ${session.id}`);
      const bgSupabase = getSupabaseAdmin();

      try {
        // 4-1. AI診断を実行
        console.log('[AI診断] 開始...');
        const readableUrls = await signStoredUrls(imageUrls, 3600);
        const diagnosisResult = await performAIDiagnosis(readableUrls);
        console.log('[AI診断] 完了:', diagnosisResult.severityScore);

        // 4-2. PDF生成（1回失敗したら即時リトライを1度）
        console.log('[PDF生成] 開始...');
        let pdfUrl: string | null = null;
        let pdfErrorMessage: string | null = null;

        const tryGenerateAndUpload = async () => {
          const pdfBuffer = await generatePDF({
            customerName: safeName,
            diagnosisId: session.id,
            ...diagnosisResult,
            imageUrls: readableUrls,
          });
          const pdfFileName = `diagnosis_${session.id}.pdf`;
          const { error: uploadError } = await bgSupabase.storage
            .from('pdfs')
            .upload(pdfFileName, pdfBuffer, {
              contentType: 'application/pdf',
              upsert: true,
            });
          if (uploadError) {
            throw new Error(`Storage upload failed: ${uploadError.message}`);
          }
          const { data: pdfUrlData } = bgSupabase.storage
            .from('pdfs')
            .getPublicUrl(pdfFileName);
          return pdfUrlData.publicUrl;
        };

        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            pdfUrl = await tryGenerateAndUpload();
            console.log(`[PDF生成] 完了(試行${attempt}):`, pdfUrl);
            pdfErrorMessage = null;
            break;
          } catch (pdfError) {
            pdfErrorMessage = pdfError instanceof Error ? pdfError.message : String(pdfError);
            console.error(`[PDF生成エラー 試行${attempt}/2]`, pdfErrorMessage);
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 1000));
            }
          }
        }

        // 4-4. DBを更新（診断結果 + PDF URL）
        const updateData: Record<string, unknown> = {
          damage_locations: diagnosisResult.damageLocations,
          damage_description: diagnosisResult.damageDescription,
          severity_score: diagnosisResult.severityScore,
          estimated_cost_min: diagnosisResult.estimatedCostMin,
          estimated_cost_max: diagnosisResult.estimatedCostMax,
          first_aid_cost: diagnosisResult.firstAidCost,
          insurance_likelihood: diagnosisResult.insuranceLikelihood,
          recommended_plan: diagnosisResult.recommendedPlan,
          // PDFにしか載っていなかった詳しい所見も保存し、Webの結果画面に出す
          diagnosis_result: {
            detailedAnalysis: diagnosisResult.detailedAnalysis,
            imageFindings: diagnosisResult.imageFindings,
            estimatedCause: diagnosisResult.estimatedCause,
            neglectRisk: diagnosisResult.neglectRisk,
            repairComparison: diagnosisResult.repairComparison,
            insuranceTips: diagnosisResult.insuranceTips,
          },
          status: pdfUrl ? 'completed' : 'pdf_failed',
        };

        if (pdfUrl) {
          updateData.pdf_url = pdfUrl;
        }

        const { error: updateError } = await bgSupabase
          .from('diagnosis_sessions')
          .update(updateData)
          .eq('id', session.id);

        if (updateError) {
          console.error('[DB更新エラー]', updateError);
          throw updateError;
        }

        console.log(`[バックグラウンド処理完了] Session: ${session.id}`);

        // 4-5. 顧客情報をcustomersテーブルに自動同期
        try {
          await syncCustomer(bgSupabase, {
            name: safeName,
            phone: safePhone === '未入力' ? undefined : safePhone,
            email: customerEmail || undefined,
            address: customerAddress || undefined,
            buildingAge: customerBuildingAge || undefined,
          });
        } catch (syncError) {
          console.error('[顧客同期エラー (non-fatal)]', syncError);
        }

        // 4-6. 管理者にメール通知を送信
        try {
          await notifyNewDiagnosis({
            customerName: safeName,
            customerPhone: safePhone,
            customerEmail: customerEmail || undefined,
            customerAddress: customerAddress || undefined,
            customerBuildingAge: customerBuildingAge || undefined,
            // 新規項目（管理通知でリード文脈・希望導線を確認できるように）
            leakSituation: leakSituation || undefined,
            prefecture: prefecture || undefined,
            hasQuote: hasQuote || undefined,
            requestType: [requestType, wishLabel].filter(Boolean).join(' / ') || undefined,
            damageLocations: diagnosisResult.damageLocations,
            estimatedCostMin: diagnosisResult.estimatedCostMin,
            estimatedCostMax: diagnosisResult.estimatedCostMax,
            insuranceLikelihood: diagnosisResult.insuranceLikelihood,
            severityScore: diagnosisResult.severityScore,
            recommendedPlan: diagnosisResult.recommendedPlan,
            secretCode,
            sessionId: session.id,
          });
        } catch (emailError) {
          console.error('[メール通知エラー (non-fatal)]', emailError);
        }
      } catch (processingError) {
        console.error(`[バックグラウンド処理エラー] Session: ${session.id}`, processingError);

        // エラー時はステータスを'error'に更新
        await bgSupabase
          .from('diagnosis_sessions')
          .update({
            status: 'error',
            damage_description: 'AI診断中にエラーが発生しました。再度お試しください。',
          })
          .eq('id', session.id);
      }
    });

    // 5. 即座にレスポンスを返す（1-2秒以内）
    return NextResponse.json({
      success: true,
      sessionId: session.id,
      secretCode,
      status: 'processing',
      message: 'AI診断を開始しました。バックグラウンドで処理中です。',
    });
  } catch (error) {
    console.error('Error in diagnosis API:', error);
    return NextResponse.json(
      { error: '診断中にエラーが発生しました。' },
      { status: 500 }
    );
  }
}
