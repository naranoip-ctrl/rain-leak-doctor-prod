/**
 * app/api/upload/route.ts
 * 画像アップロードAPIエンドポイント
 * 
 * サーバーサイドでのみ実行されるため、supabaseAdmin を使用
 */

import { NextRequest, NextResponse } from 'next/server';
// ⚠️ 重要: サーバーサイド専用のクライアントをインポート
import { supabaseAdmin } from '@/lib/supabase/server';
import sharp from 'sharp';
import { allow, clientIp, HOUR, TOO_MANY } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  try {
    if (!allow(`upload:${clientIp(request)}`, 40, HOUR) || !allow('upload:all', 1000, 24 * HOUR)) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'ファイルが選択されていません。' }, { status: 400 });
    }

    // ファイルサイズチェック（16MB以下）
    if (file.size > 16 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'ファイルサイズが大きすぎます。16MB以下のファイルを選択してください。' },
        { status: 400 }
      );
    }

    // ファイルをBufferに変換（any型で型エラーを回避）
    const arrayBuffer = await file.arrayBuffer();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let buffer: any = Buffer.from(arrayBuffer);

    // HEIC形式の場合はJPEGに変換
    const mimeType = file.type;
    let finalMimeType = mimeType;
    let fileExtension = file.name.split('.').pop()?.toLowerCase() || 'jpg';

    if (mimeType === 'image/heic' || mimeType === 'image/heif' || fileExtension === 'heic' || fileExtension === 'heif') {
      console.log('Converting HEIC to JPEG...');
      buffer = await sharp(buffer).jpeg({ quality: 90 }).toBuffer();
      finalMimeType = 'image/jpeg';
      fileExtension = 'jpg';
    }

    // 中身が写真として読めるものだけを保存する(名前や申告された種類は信用しない)
    const format = await sharp(buffer).metadata().then((m) => m.format).catch(() => undefined);
    const allowed: Record<string, [string, string]> = {
      jpeg: ['image/jpeg', 'jpg'], png: ['image/png', 'png'], webp: ['image/webp', 'webp'], gif: ['image/gif', 'gif'],
    };
    if (!format || !allowed[format]) {
      return NextResponse.json({ error: '写真ファイル（JPEG・PNGなど）を選択してください。' }, { status: 400 });
    }
    [finalMimeType, fileExtension] = allowed[format];

    // ファイル名を生成（ランダムUUID + 拡張子）
    const fileName = `${crypto.randomUUID()}.${fileExtension}`;

    // Supabase Storageにアップロード（supabaseAdmin を使用）
    const { data, error } = await supabaseAdmin.storage
      .from('images')
      .upload(fileName, buffer, {
        contentType: finalMimeType,
        upsert: false,
      });

    if (error) {
      console.error('Error uploading to Supabase Storage:', error);
      return NextResponse.json(
        { error: 'ファイルのアップロードに失敗しました。' },
        { status: 500 }
      );
    }

    // 公開URLを取得
    const { data: urlData } = supabaseAdmin.storage.from('images').getPublicUrl(fileName);

    return NextResponse.json({
      success: true,
      url: urlData.publicUrl,
      fileName,
    });
  } catch (error) {
    console.error('Error in upload API:', error);
    return NextResponse.json(
      { error: 'アップロード中にエラーが発生しました。' },
      { status: 500 }
    );
  }
}
