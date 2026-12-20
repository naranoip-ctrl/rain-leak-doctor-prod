import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { BlogHeader, BlogFooter } from '@/components/BlogChrome';
import { JsonLd } from '@/components/JsonLd';
import { BUSINESS_INFO, ORGANIZATION_ID, SITE_NAME, SITE_URL } from '@/lib/site';

const title = '雨漏り調査の現場記録｜散水・赤外線・ドローン・ロープの写真';
const description = '大阪市大正区の工場で、外から水をかけて室内の漏れを再現した調査など、当社の現場写真を撮影日と一緒に載せています。分かったことと、写真だけでは分からないことを分けて書きました。';

export const metadata: Metadata = {
  title: `${title} | ${SITE_NAME}`,
  description,
  alternates: { canonical: '/genba' },
  openGraph: {
    title, description, url: `${SITE_URL}/genba`, siteName: SITE_NAME, locale: 'ja_JP', type: 'article',
    images: [{ url: '/images/genba/taisho-sansui.jpg', width: 1000, height: 750, alt: '工場の外壁と基礎の取り合いに散水しているところ' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/images/genba/taisho-sansui.jpg'] },
};

type Shot = { src: string; w: number; h: number; alt: string; caption: string };

function Shots({ shots }: { shots: Shot[] }) {
  return (
    <div className="my-6 grid gap-5 sm:grid-cols-2">
      {shots.map((shot) => (
        <figure key={shot.src}>
          <Image src={`/images/genba/${shot.src}`} alt={shot.alt} width={shot.w} height={shot.h} sizes="(max-width: 639px) 100vw, 420px" className="h-auto w-full" />
          <figcaption className="mt-2 text-sm leading-relaxed text-slate-600">{shot.caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="my-5 border-t border-slate-200">
      {rows.map(([name, value]) => (
        <div key={name} className="grid grid-cols-[7rem_1fr] gap-3 border-b border-slate-200 py-3 text-base leading-relaxed">
          <dt className="text-slate-600">{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const h2 = 'text-2xl !font-bold text-primary';

export default function GenbaPage() {
  return (
    <div className="editorial-page min-h-screen">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Article',
            headline: title,
            description,
            url: `${SITE_URL}/genba`,
            mainEntityOfPage: `${SITE_URL}/genba`,
            image: ['taisho-sansui.jpg', 'taisho-rousui.jpg', 'rope-ato.jpg'].map((f) => `${SITE_URL}/images/genba/${f}`),
            datePublished: '2026-12-20',
            dateModified: '2026-12-20',
            inLanguage: 'ja',
            author: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: BUSINESS_INFO.name },
            publisher: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: BUSINESS_INFO.name },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'トップ', item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: '現場記録', item: `${SITE_URL}/genba` },
            ],
          },
        ],
      }} />
      <BlogHeader />
      <article className="container">
        <nav aria-label="パンくず" className="mb-4 text-sm text-slate-600"><Link href="/" className="underline underline-offset-4">トップ</Link> / 現場記録</nav>
        <h1 className="!font-bold text-primary">雨漏り調査の現場記録</h1>
        <p className="mt-2 text-sm text-slate-600">更新 2026-12-20｜{BUSINESS_INFO.name}</p>
        <p className="mt-6 text-lg leading-loose">
          <strong>当社では、疑わしい場所に外から水をかけ、室内側で同じ漏れが出た時に、原因を「特定した」としています。</strong>
          赤外線の画像だけでは特定とはしません。ここには当社が撮った現場の写真を、撮影日と一緒に載せています。建物やお客様が分かる情報は省いています。
        </p>

        <section className="mt-12" aria-labelledby="taisho">
          <h2 id="taisho" className={h2}>大阪市大正区の工場｜壁ぎわの床が濡れる</h2>
          <p className="mt-3 text-base leading-loose">基礎とALC（軽いコンクリートの外壁材）の取り合いに外から水をかけたところ、室内の壁ぎわの床で漏水を確認しました。</p>
          <Facts rows={[
            ['調査日', '2026年9月14日'],
            ['建物', '鉄骨ALC造 2階建ての工場'],
            ['行った調査', '目視、散水、赤外線'],
            ['特定した場所', '基礎とALCの取り合い部分'],
            ['おすすめした補修', '取り合い部分のコーキング'],
          ]} />
          <Shots shots={[
            { src: 'taisho-sansui.jpg', w: 1000, h: 750, alt: '工場の外壁の足元に散水ノズルを固定した様子', caption: '外側。疑わしい取り合いに向けて、散水ノズルを固定しました。' },
            { src: 'taisho-nozzle.jpg', w: 1000, h: 638, alt: '基礎と外壁材の取り合いに水を当てている近景', caption: '近くから。基礎と外壁材の取り合いに水を当てています。' },
            { src: 'taisho-rousui.jpg', w: 1000, h: 732, alt: '室内の壁ぎわの床に水が出ている様子', caption: '室内側。散水のあと、壁ぎわの床で漏水を確認しました。' },
            { src: 'taisho-mieru.jpg', w: 640, h: 480, alt: '室内の壁ぎわの通常写真', caption: '赤外線で調べた場所の通常の写真。' },
            { src: 'taisho-netsu.jpg', w: 640, h: 480, alt: '室内の壁ぎわの赤外線画像。温度の低い部分が青い', caption: '赤外線の画像。周りより温度の低い部分が青く写っています。散水と目視の結果と合わせて判断しました。' },
          ]} />
        </section>

        <section className="mt-12" aria-labelledby="rope">
          <h2 id="rope" className={h2}>大阪市内のマンション｜外壁のすき間をロープで補修</h2>
          <p className="mt-3 text-base leading-loose">足場を組まず、ロープで外壁に取りついて、金物のまわりやひび割れを補修材でふさぎました。</p>
          <Facts rows={[['作業日', '2024年7月22日'], ['行った作業', 'ロープアクセスでの外壁の部分補修']]} />
          <Shots shots={[
            { src: 'rope-mae.jpg', w: 750, h: 1000, alt: '外壁の金物のまわりが欠け、さびが垂れている', caption: '補修の前。金物のまわりが欠け、さびが垂れています。' },
            { src: 'rope-ato.jpg', w: 750, h: 1000, alt: '同じ場所を補修材でふさいだ様子', caption: '補修の後。同じ場所を補修材でふさぎました。' },
          ]} />
        </section>

        <section className="mt-12" aria-labelledby="izumi">
          <h2 id="izumi" className={h2}>大阪府和泉市のオフィスビル｜屋上を真上から撮影</h2>
          <p className="mt-3 text-base leading-loose">室内では天井材がはがれて垂れ下がっていました。屋上は、ドローンの通常のカメラと赤外線カメラで真上から撮りました。</p>
          <Facts rows={[['撮影日', '2022年5月26日・27日'], ['行った調査', '室内の目視、ドローンでの撮影（通常・赤外線）'], ['写真では分からないこと', 'この写真だけでは、水の入口は決められません']]} />
          <Shots shots={[
            { src: 'izumi-tenjo.jpg', w: 1000, h: 750, alt: '天井材がはがれて垂れ下がった室内', caption: '室内。天井材がはがれて垂れ下がっています。' },
            { src: 'izumi-okujo.jpg', w: 1000, h: 750, alt: 'ドローンで真上から撮った屋上', caption: '屋上。水のたまった跡や、防水の傷みを見ます。' },
            { src: 'izumi-okujo-netsu.jpg', w: 640, h: 512, alt: '同じ屋上の赤外線画像', caption: '同じ屋上の赤外線画像。温度の違いは手がかりで、日の当たり方や材料でも変わります。' },
          ]} />
        </section>

        <section className="mt-12" aria-labelledby="himeji">
          <h2 id="himeji" className={h2}>兵庫県姫路市の戸建て｜屋根に上がらずに全体を撮影</h2>
          <p className="mt-3 text-base leading-loose">足場を組まず、ドローンで瓦屋根の全体を撮りました。</p>
          <Facts rows={[['撮影日', '2022年6月24日'], ['行った調査', 'ドローンでの撮影（通常・赤外線）'], ['写真では分からないこと', '瓦の下の防水紙の状態は、上からの写真では見えません']]} />
          <Shots shots={[
            { src: 'himeji-yane.jpg', w: 1000, h: 750, alt: 'ドローンで撮った瓦屋根', caption: '通常のカメラ。瓦のずれや割れを拡大して見ます。' },
            { src: 'himeji-yane-netsu.jpg', w: 640, h: 512, alt: 'ドローンの赤外線カメラで撮った屋根', caption: '赤外線カメラ。屋根の向きや材料の違いでも色が変わるため、通常の写真と見比べます。' },
          ]} />
        </section>

        <section className="mt-12 border-t-2 border-slate-800 pt-8" aria-labelledby="next">
          <h2 id="next" className={h2}>ご自宅の雨漏りも、まず写真で</h2>
          <p className="mt-3 text-base leading-loose">写真1枚から無料で見ます。名前も電話番号も要りません。原因の特定には、現地の調査が必要です。</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/diagnosis" className="inline-flex min-h-12 items-center rounded-sm bg-cta px-6 text-base font-bold text-white hover:bg-cta-dark">写真を無料で見てもらう</Link>
            <Link href="/#pricing" className="inline-flex min-h-12 items-center rounded-sm border border-slate-400 px-6 text-base font-bold text-primary">現地調査の料金を見る</Link>
          </div>
        </section>
      </article>
      <BlogFooter />
    </div>
  );
}
