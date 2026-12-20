/**
 * lib/supabase/signed-url.ts
 * 写真・PDFの保存先は非公開。DBに残る保存先URLから、見せる直前に期限付きURLを作る。
 * 引っ越し前の supabase.co のURLも、同じファイルがこのサーバーにあるため読み替えられる。
 */
import { getSupabaseAdmin } from '@/lib/supabase/server';

const STORED = /^https?:\/\/[^/]+\/storage\/v1\/object\/(?:public|sign)\/(images|pdfs)\/([^/?#]+)/;

export function storedObject(url: unknown): { bucket: string; path: string } | null {
  const m = typeof url === 'string' ? url.match(STORED) : null;
  return m ? { bucket: m[1], path: decodeURIComponent(m[2]) } : null;
}

/** 自社の保存先以外(サイト内の見本画像など)はそのまま返す。署名できない時は null */
export async function signStoredUrl(url: string, seconds: number): Promise<string | null> {
  const object = storedObject(url);
  if (!object) return url;
  const { data, error } = await getSupabaseAdmin().storage
    .from(object.bucket)
    .createSignedUrl(object.path, seconds);
  if (error) {
    console.error('[署名URLの作成に失敗]', object.bucket, error.message);
    return null;
  }
  return data.signedUrl;
}

export async function signStoredUrls(urls: unknown, seconds: number): Promise<string[]> {
  if (!Array.isArray(urls)) return [];
  const signed = await Promise.all(urls.map((u) => signStoredUrl(String(u), seconds)));
  return signed.filter((u): u is string => !!u);
}
