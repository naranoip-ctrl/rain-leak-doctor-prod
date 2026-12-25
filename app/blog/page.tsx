import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, Clock, ArrowRight, Tag } from 'lucide-react';
import { getAllPosts, getPostImageUrl } from '@/lib/blog';
import { COMPANY_URL, DEFAULT_OG_IMAGE, ORGANIZATION_ID, SITE_NAME, SITE_URL, website } from '@/lib/site';
import { BlogHeader, BlogFooter } from '@/components/BlogChrome';
import { JsonLd } from '@/components/JsonLd';

export const metadata: Metadata = {
  title: 'お役立ち情報｜雨漏り・12条点検の基礎知識 | 雨漏りドクター',
  description:
    '大阪・関西の雨漏り点検と、建築基準法12条の定期報告（12条点検）について、建物オーナー・住まい手向けにやさしく解説する情報ページです。',
  alternates: { canonical: '/blog' },
  openGraph: {
    title: 'お役立ち情報｜雨漏り・12条点検の基礎知識',
    description: '雨漏りと12条点検の基礎知識をまとめています。',
    type: 'website',
    url: `${SITE_URL}/blog`,
    siteName: SITE_NAME,
    locale: 'ja_JP',
    images: [{ ...DEFAULT_OG_IMAGE, url: getPostImageUrl() }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'お役立ち情報｜雨漏り・12条点検の基礎知識',
    description: '雨漏りと12条点検の基礎知識をまとめています。',
    images: [{ ...DEFAULT_OG_IMAGE, url: getPostImageUrl() }],
  },
};

// 記事はビルド時に静的生成。Make が .md を commit → 再デプロイで反映。
export const dynamic = 'force-static';

const CATEGORY_STYLE: Record<string, string> = {
  雨漏り: 'bg-cta/10 text-cta',
  '12条点検': 'bg-primary/10 text-primary',
  お役立ち: 'bg-slate-100 text-slate-600',
  お知らせ: 'bg-accent/10 text-accent-dark',
};

export default function BlogIndex() {
  const posts = getAllPosts();

  // 構造化データ（一覧ページ）。画面に出ている記事の題名・概要・日付だけを使う。
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE_URL}/blog`,
    url: `${SITE_URL}/blog`,
    name: 'お役立ち情報｜雨漏り・12条点検の基礎知識',
    description: metadata.description,
    inLanguage: 'ja',
    isPartOf: { '@type': 'WebSite', '@id': website['@id'], name: SITE_NAME, url: SITE_URL },
    publisher: {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: '株式会社ドローン工務店',
      url: COMPANY_URL,
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: posts.length,
      itemListElement: posts.map((post, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'BlogPosting',
          '@id': `${SITE_URL}/blog/${post.slug}`,
          url: `${SITE_URL}/blog/${post.slug}`,
          headline: post.title,
          description: post.description,
          datePublished: post.date,
        },
      })),
    },
  };

  return (
    <div className="editorial-page min-h-screen bg-slate-50 font-sans">
      <BlogHeader />
      <JsonLd data={jsonLd} />

      <section className="bg-primary text-white py-16">
        <div className="container">
          <p className="text-accent font-bold text-sm mb-2">お役立ち情報</p>
          <h1 className="text-3xl md:text-4xl font-black leading-tight">
            雨漏りと12条点検の、<br className="md:hidden" />知っておきたい基礎知識
          </h1>
          <p className="text-slate-300 mt-4 max-w-2xl">
            大阪・関西の現場目線で、雨漏りの見分け方や、建物オーナー様向けの12条点検（定期報告）の基本を整理しています。
          </p>
        </div>
      </section>

      <main className="container py-12">
        {posts.length === 0 ? (
          <p className="text-center text-slate-500 py-20">記事を準備中です。</p>
        ) : (
          <div className="post-grid">
            {posts.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="group flex flex-col bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-lg transition-all overflow-hidden"
              >
                {post.cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={getPostImageUrl(post.cover)} alt={post.title} className="w-full h-44 object-cover" />
                )}
                <div className="flex flex-col flex-1 p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${CATEGORY_STYLE[post.category] ?? 'bg-slate-100 text-slate-600'}`}>
                      {post.category}
                    </span>
                  </div>
                  <h2 className="font-bold text-lg text-primary leading-snug group-hover:text-cta transition-colors">
                    {post.title}
                  </h2>
                  <p className="text-sm text-slate-600 mt-3 line-clamp-3 flex-1">{post.description}</p>
                  <div className="flex items-center gap-4 text-xs text-slate-400 mt-4 pt-4 border-t border-slate-100">
                    <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{post.date}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />約{post.readingMinutes}分</span>
                    <span className="ml-auto flex items-center gap-1 text-cta font-bold group-hover:gap-2 transition-all">
                      読む <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* 一覧の後に、記事と同じ診断への入口と現場記録への道（2026-12-25 追加） */}
        <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
          <p className="text-sm leading-relaxed text-slate-700">
            雨のしみや濡れた跡の写真があれば、無料で見てもらえます。名前も電話番号も要りません。営業電話はしません（連絡を希望した方だけにご連絡します）。
          </p>
          <Link
            href="/diagnosis"
            className="mt-4 inline-flex items-center justify-center w-full sm:w-auto h-12 px-6 bg-cta hover:bg-cta-dark text-white font-bold rounded-full transition-all"
          >
            写真を無料で見てもらう <ArrowRight className="h-4 w-4 ml-2" />
          </Link>
          <p className="mt-5 pt-5 border-t border-slate-100 text-sm leading-relaxed text-slate-600">
            当社が実際に調べた現場の写真は、撮影日と一緒に
            <Link href="/genba" className="mx-1 font-bold text-primary underline underline-offset-4 hover:text-cta">雨漏り調査の現場記録</Link>
            にまとめています。
          </p>
        </div>

        {posts.some((p) => p.tags.length > 0) && (
          <div className="mt-12 flex flex-wrap items-center gap-2 justify-center text-sm">
            <Tag className="h-4 w-4 text-slate-400" />
            {[...new Set(posts.flatMap((p) => p.tags))].map((tag) => (
              <span key={tag} className="px-3 py-1 bg-white border border-slate-200 rounded-full text-slate-600">
                {tag}
              </span>
            ))}
          </div>
        )}
      </main>

      <BlogFooter />
    </div>
  );
}
