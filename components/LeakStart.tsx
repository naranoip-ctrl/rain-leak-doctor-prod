'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { trackEvent } from '@/lib/analytics';
import { BUSINESS_INFO } from '@/lib/site';
import type { ContactConfig } from '@/components/approved-rain-leak/ApprovedLanding';
import s from './LeakStart.module.css';

// 最初の1問。答えた場所は ?place= で写真診断の「気になっている症状」へ引き継ぐ。
const PLACES = [
  { id: 'tenjo', label: '天井', title: '今日、しみの輪郭を鉛筆で薄くなぞってください', text: 'そばに日付も書きます。次の雨のあとに線の外まで広がっていれば、今も水が入っている手がかりになります。上の階に水まわりがある時は、配管の水漏れのこともあります。' },
  { id: 'mado', label: '窓のまわり', title: '濡れた日の「風向き」を書き残してください', text: '風の強い雨の日だけ濡れるなら、窓枠と外壁のすき間など、横から雨が当たる場所が候補になります。結露で濡れることもあるので、晴れて寒い朝の様子も見てください。' },
  { id: 'kabe', label: '壁', title: '晴れが続いた日にも、湿っているか触ってください', text: '雨のあとだけ湿るなら、外から雨が入っている手がかりです。晴れの日も湿るなら、壁の中の配管や結露の可能性もあります。' },
  { id: 'veranda', label: 'ベランダの下', title: 'ベランダの排水口に、落ち葉や泥がないか見てください', text: '詰まって水がたまると、床や立ち上がりの傷んだ所から下の階へ入ることがあります。取れるごみは取り、次の雨で変わるかを見ます。' },
] as const;

export function LeakStart({ contact }: { contact: ContactConfig }) {
  const [placeId, setPlaceId] = useState<string>('');
  const place = PLACES.find((p) => p.id === placeId);

  const choose = (id: string) => {
    setPlaceId(id);
    trackEvent('leak_place', { place: id });
  };

  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <div className={s.wrap}>
        <div className={s.left}>
          <div>
            <h1 id="hero-title">その雨漏り、<br />原因から見極める。</h1>
            <p className={s.lead}>目視・赤外線・散水で、原因の候補を検証。</p>
          </div>
          <figure className={s.photo}>
            <Image src="/images/genba/tenjo-shimi.jpg" alt="雨漏りで天井板に黒いしみが出た和室の天井" width={900} height={600} sizes="(max-width: 899px) 100vw, 540px" priority />
            <figcaption>当社の現場写真。雨漏りで天井板にしみが出た和室です。</figcaption>
          </figure>
        </div>
        <div>
          <h2 className={s.ask} id="leak-ask">しみは、どこに出ましたか？</h2>
          <div className={s.places} role="group" aria-labelledby="leak-ask">
            {PLACES.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === placeId} onClick={() => choose(p.id)}>{p.label}</button>
            ))}
          </div>
          <div aria-live="polite">
            {place && (
              <div className={s.answer}>
                <h3>{place.title}</h3>
                <p>{place.text}</p>
                <p className={s.danger}>照明やコンセントのそばが濡れている時は、触らずに、その場所のブレーカーを切ってください。</p>
              </div>
            )}
          </div>
          <Link className={s.cta} href={place ? `/diagnosis?place=${place.id}` : '/diagnosis'} onClick={() => trackEvent('leak_start_to_diagnosis', { place: place?.id ?? 'none' })}>
            {place ? `「${place.label}」の写真を無料で見てもらう` : '写真を無料で見てもらう'}
          </Link>
          <p className={s.calm}>無料。名前も電話番号も要りません。営業電話はしません（連絡を希望した方だけにご連絡します）。</p>
          <div className={s.sub}>
            <a href={contact.line.href} onClick={contact.line.onClick} target="_blank" rel="noopener noreferrer">LINEで匿名相談</a>
            <a href={contact.phone.href} onClick={contact.phone.onClick}>電話 0120-410-654</a>
          </div>
          <div className={s.price}>
            現地の原因特定調査は、木造戸建てで<strong>税込55,000円〜</strong>（報告書付き）。<strong>特定できなければ、基本調査料は0円です。</strong>
            <small>※事前合意したロープ・仮設・部分開口などの作業費は、特定の可否にかかわらず発生する場合があります。結果別のお支払総額は契約前にご提示します。</small>
            <a href="#pricing">料金をくわしく見る</a>
          </div>
          <div className={s.operator}>
            <Image src="/images/representative.png" alt="代表 坂井友哉" width={144} height={144} sizes="72px" />
            <p><strong>{BUSINESS_INFO.name}　代表 坂井友哉</strong><br />調査も工事も行う建設会社が運営しています。<br />{BUSINESS_INFO.license}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
