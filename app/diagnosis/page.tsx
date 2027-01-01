/**
 * app/diagnosis/page.tsx
 * 診断フォームページ
 * 
 * 1画面に1問ずつ聞き、途中で「先に見る場所」を返してから写真を選んでもらう。写真以外は任意。
 * 受付後は合言葉を案内し、診断APIの状態を確認する。
 */
'use client';

import AreaAsk from '@/components/AreaAsk';
import { contactWishError, type Wish } from '@/components/ContactWish';
import { LeakSpots, leakSpots } from '@/components/LeakSpots';
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { DiagnosisReceipt } from '@/components/DiagnosisReceipt';
import { ArrowRight, Check, CircleAlert } from 'lucide-react';
import styles from './Diagnosis.module.css';
import { ImageUpload } from '@/components/ImageUpload';
import { trackEvent, trackFormStart, trackFormSubmit, trackInspectionRequest, trackLineClick } from '@/lib/analytics';
import { useScrollReveal } from '@/components/useScrollReveal';

// トップの最初の質問で選んだ場所を、1問目に選んだ状態で引き継ぐ（選び直せる）
const LEAK_PLACES: Record<string, string> = { tenjo: '天井', mado: '窓のまわり', kabe: '壁', veranda: 'ベランダの下' };

const WHEN_NOTE: Record<string, string> = {
  '雨の日だけ': '雨の日だけ出るなら、雨水が入っている見込みが高めです。',
  '台風や強い雨の時だけ': '強い雨の時だけなら、風で吹き込むすき間も先に見ます。',
  '晴れの日も濡れている': '晴れの日も濡れるなら、水道管の水もれや結露も候補に入れます。',
  'まだ分からない': '次に雨が降った時、しみの大きさを写真に残すと手がかりになります。',
};
const BUILDING_AGES = ['5年未満', '5〜10年', '10〜20年', '20〜30年', '30年以上', '不明'];
const REPAIRS = ['はじめて', '直したのに、また出た', '分からない'];

// 画面の順番。hint は質問ではないので番号に数えない。
const SCREENS = ['place', 'when', 'age', 'repair', 'hint', 'photo', 'area', 'contact'] as const;
const PHOTO = SCREENS.indexOf('photo');
const QUESTION_TOTAL = SCREENS.length - 1;

type DiagnosisStep = 'form' | 'uploading' | 'result';

// 関西6府県（現地点検案内の対象）。関西外はオンライン完結を案内する。
const KANSAI_PREFECTURES = ['大阪府', '京都府', '兵庫県', '奈良県', '滋賀県', '和歌山県'];

const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];

// third-place-ai.jp（他社見積チェック）への導線。URLは確定済み。
const THIRD_PLACE_QUOTE_URL = 'https://third-place-ai.jp/';

export default function DiagnosisPage() {
  const [contactWish, setContactWish] = useState<Wish>('');
  const [step, setStep] = useState<DiagnosisStep>('form');

  // フォーム入力
  // 雨漏りの状況・希望（一次判定の文脈／導線分岐に使用。写真以外は任意）
  const [leakSituation, setLeakSituation] = useState('');
  const [screen, setScreen] = useState(0);
  const [places, setPlaces] = useState<string[]>([]); // 複数選べる
  const [leakWhen, setLeakWhen] = useState('');
  const [repaired, setRepaired] = useState('');
  const [outsideKansai, setOutsideKansai] = useState(false);
  const [prefecture, setPrefecture] = useState('');
  const [hasQuote, setHasQuote] = useState(''); // 他社見積の有無
  const [requestType, setRequestType] = useState('無料一次判定'); // 希望
  // 連絡先（任意・匿名可）
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerBuildingAge, setCustomerBuildingAge] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  // 端末の「進む」などで、答えや写真がそろっていない先の画面へ飛ばないようにする
  const furthest = useRef(0);
  furthest.current = places.length === 0 ? 0 : images.length === 0 ? PHOTO : SCREENS.length - 1;
  const visitId = useRef(''); // 再読み込み前の古い履歴と見分けるための印

  // 関西判定（現地点検案内 / 関西外はオンライン完結）
  const isKansai = KANSAI_PREFECTURES.includes(prefecture);

  // 結果
  const [secretCode, setSecretCode] = useState('');
  const [sessionId, setSessionId] = useState('');

  // エラー・ローディング
  const [error, setError] = useState('');
  const [uploadProgress, setUploadProgress] = useState('');

  const [analysisStatus, setAnalysisStatus] = useState('processing');

  useScrollReveal('.diagnosis-refresh header, .diagnosis-refresh main > *');

  useEffect(() => {
    const place = LEAK_PLACES[new URLSearchParams(window.location.search).get('place') ?? ''];
    if (place) {
      setPlaces((current) => (current.length ? current : [place]));
    }
  }, []);

  // 計測: フォーム初回操作（form_start）をセッション内で1回だけ発火させるためのフラグ
  const formStarted = useRef(false);
  const handleFirstInteraction = () => {
    if (formStarted.current) return;
    formStarted.current = true;
    trackFormStart();
  };

  // 端末の「戻る」でも1問前に戻れるよう、画面ごとに履歴を積む。depth は積んだ数。
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const goTo = (next: number) => {
    moved.current = true;
    setError('');
    const depth = (window.history.state?.diagnosisDepth ?? 0) + 1;
    window.history.pushState({ diagnosisVisit: visitId.current, diagnosisScreen: next, diagnosisDepth: depth }, '');
    setScreen(next);
    trackEvent('diagnosis_step', { step: SCREENS[next] });
  };
  const answer = (save: () => void) => {
    handleFirstInteraction();
    save();
    goTo(screen + 1);
  };
  useEffect(() => {
    visitId.current = `${Date.now()}-${Math.random()}`;
    const onPop = (event: PopStateEvent) => {
      moved.current = true;
      setError('');
      const known = event.state?.diagnosisVisit === visitId.current;
      setScreen(known ? Math.min(event.state.diagnosisScreen, furthest.current) : 0);
    };
    window.addEventListener('popstate', onPop);
    // 再読み込みや別ページから戻った時は答えが空なので、残った履歴を巻き戻して1問目から始める
    const stale = window.history.state?.diagnosisDepth ?? 0;
    if (stale > 0) window.history.go(-stale);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    headingRef.current?.focus({ preventScroll: true });
  }, [screen]);

  // 受付後は、4桁の番号が最初に見えるように上へ戻す。質問の履歴は残さず、次の「戻る」で前のページへ出られるようにする
  useEffect(() => {
    if (step !== 'result') return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const depth = window.history.state?.diagnosisDepth ?? 0;
    if (depth > 0) window.history.go(-depth);
  }, [step]);

  // Report the actual asynchronous state; elapsed time is not proof of completion.
  useEffect(() => {
    if (step !== 'result' || !sessionId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function checkStatus() {
      try {
        const response = await fetch(`/api/diagnosis/status/${sessionId}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Status unavailable');
        const data = await response.json();
        if (controller.signal.aborted) return;
        setAnalysisStatus(data.status === 'completed' && !data.hasPdf ? 'pdf_failed' : data.status || 'unknown');
        if (['completed', 'pdf_failed', 'error'].includes(data.status)) return;
      } catch {
        if (controller.signal.aborted) return;
        setAnalysisStatus('unknown');
      }
      timer = setTimeout(checkStatus, 5000);
    }
    checkStatus();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [step, sessionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingImages) return;
    setError('');

    // バリデーション（写真1枚以上で送信可・最大3枚。連絡先・属性は任意・匿名可）
    // 「ちょうど3枚」必須は離脱要因(GA: form_start 11→submit 0)のため1〜3枚に緩和。
    if (images.length < 1) {
      setError('写真を1枚以上アップロードしてください。');
      return;
    }

    const wishError = contactWishError(contactWish, customerPhone, customerEmail);
    if (wishError) {
      setError(wishError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 選んだ答えは、これまでの「症状・状況」の欄にまとめて渡す
    const situation = [
      places.length && `しみが出た場所：${places.join('、')}`,
      leakWhen && `濡れる時：${leakWhen}`,
      repaired && `前の修理：${repaired}`,
      leakSituation.trim(),
    ].filter(Boolean).join('\n');

    setStep('uploading');
    setUploadProgress('画像をアップロードしています...');

    try {
      // 1. 画像をアップロード（既に圧縮済み）
      const imageUrls: string[] = [];
      for (let i = 0; i < images.length; i++) {
        setUploadProgress(`画像をアップロードしています... (${i + 1}/${images.length})`);

        const formData = new FormData();
        formData.append('file', images[i]);

        const uploadResponse = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!uploadResponse.ok) {
          const uploadError = await uploadResponse.json();
          throw new Error(uploadError.error || 'アップロードに失敗しました。');
        }

        const uploadResult = await uploadResponse.json();
        imageUrls.push(uploadResult.url);
      }

      // 2. 診断APIを呼び出し（即座にレスポンスが返る）
      setUploadProgress('写真の自動解析を開始しています...');

      const diagnosisResponse = await fetch('/api/diagnosis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          customerAddress,
          customerBuildingAge,
          imageUrls,
          // 新規項目（一次判定の文脈・導線分岐・管理通知用）
          leakSituation: situation,
          prefecture,
          hasQuote,
          requestType,
          contactWish,
        }),
      });

      if (!diagnosisResponse.ok) {
        const diagError = await diagnosisResponse.json();
        throw new Error(diagError.error || '診断の開始に失敗しました。');
      }

      const diagResult = await diagnosisResponse.json();

      // 3. 即座に結果画面を表示
      setSecretCode(diagResult.secretCode);
      setSessionId(diagResult.sessionId);
      setAnalysisStatus('processing');
      setStep('result');

      // 計測: 診断送信成功（form_submit）。UTM/gclid は trackEvent 側で自動付与。
      trackFormSubmit({
        building_age: customerBuildingAge,
        prefecture,
        request_type: requestType,
        has_quote: hasQuote,
        is_kansai: isKansai,
      });
      // 希望が「現地点検」の送信は inspection_request も発火（現地点検リードの計測）。
      if (requestType === '現地点検') {
        trackInspectionRequest({ prefecture, is_kansai: isKansai });
      }
    } catch (err: any) {
      console.error('Diagnosis error:', err);
      setError(err.message || 'エラーが発生しました。もう一度お試しください。');
      setStep('form');
    }
  };


  // ============================================================
  // 結果画面（4桁番号表示 + AI解析中アニメーション + LINE誘導）
  // ============================================================
  if (step === 'result') {
    return (
      <div className="diagnosis-refresh min-h-screen">
        <PageHeader />
        <main className={`container max-w-lg ${styles.main}`}>
          <div className={styles.intro}>
            <div className={styles.accepted}>{analysisStatus === 'error' ? <CircleAlert size={24} aria-hidden="true" /> : <Check size={24} aria-hidden="true" />}</div>
            <h1 className={styles.resultHeading}>{analysisStatus === 'error' ? '診断を完了できませんでした' : '写真を受け付けました'}</h1>
            <p className={styles.description}>{analysisStatus === 'error' ? '写真を選び直して、もう一度お試しください。' : 'あとは、この番号をLINEで送るだけ。'}</p>
          </div>
          {analysisStatus === 'error' ? <button type="button" className={styles.submit} onClick={() => { setStep('form'); goTo(PHOTO); }}>写真を選び直す</button> : <DiagnosisReceipt code={secretCode} source="diagnosis_result" pdfFailed={analysisStatus === 'pdf_failed'} />}
          <p role="status" className={styles.note}>{analysisStatus === 'completed' ? '診断結果の準備ができました。LINEで番号を送ってください。' : analysisStatus === 'pdf_failed' ? '診断の概要は、下のリンクから確認できます。' : analysisStatus === 'processing' ? '写真を自動解析しています。' : analysisStatus === 'error' ? '診断は無料でやり直せます。' : '診断の準備状況を確認しています。'}</p>
          {sessionId && <Link href={`/result/${sessionId}`} className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">診断状況・結果を見る</Link>}
          {sessionId && analysisStatus !== 'error' && (
            <div className="mt-5">
              <AreaAsk
                key={sessionId}
                question="雨漏りしている建物は、どの地域ですか？"
                note="押すだけで伝わります。答えなくても、診断結果は受け取れます。"
                initial={prefecture}
                replyFor={(name) => KANSAI_PREFECTURES.includes(name) ? `${name}は現地点検の対応エリアです。ご希望に応じてご案内します。` : `${name}は、写真からのオンライン一次判定で対応します（現地点検は対象外の場合があります）。`}
                onSave={async (name, city) => {
                  const response = await fetch('/api/diagnosis/area', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId, secretCode, prefecture: name, city }),
                  });
                  if (!response.ok) throw new Error('area');
                }}
              />
            </div>
          )}
          <details className={styles.help}>
            <summary>結果が届かないとき</summary>
            <p>「生成中」と届いたら、少し待ってから番号をもう一度送ってください。合言葉は受付から24時間有効です。レポートはLINEで受け取れます。</p>
          </details>
        </main>
      </div>
    );
  }

  // ============================================================
  // アップロード中の画面
  // ============================================================
  if (step === 'uploading') {
    return (
      <div className="diagnosis-refresh min-h-screen">
        <PageHeader />
        <main className="container flex min-h-[60vh] items-center justify-center">
        <div className="text-center p-8" role="status">
          <div className="relative mx-auto mb-6" style={{ width: 80, height: 80 }}>
            <div className="animate-spin rounded-full h-20 w-20 border-4 border-cyan-100"></div>
            <div className="animate-spin rounded-full h-20 w-20 border-4 border-accent-dark border-t-transparent absolute top-0 left-0"></div>
          </div>
          <p className="text-lg font-bold text-primary mb-2">{uploadProgress}</p>
          <p className="text-sm text-slate-500">しばらくお待ちください</p>
        </div>
        </main>
      </div>
    );
  }

  // ============================================================
  // フォーム画面（1画面に1問）
  // ============================================================
  const name = SCREENS[screen];
  const hintAt = SCREENS.indexOf('hint');
  const number = screen < hintAt ? screen + 1 : screen;
  const spots = leakSpots(places);
  const heading = (text: React.ReactNode) => <h2 ref={headingRef} tabIndex={-1} className={styles.question}>{text}</h2>;
  const choices = (items: string[], value: string, save: (v: string) => void) => (
    <div className={styles.options}>
      {items.map((item) => <button key={item} type="button" aria-pressed={value === item} onClick={() => answer(() => save(item))}>{item}</button>)}
    </div>
  );

  return (
    <div className="diagnosis-refresh min-h-screen">
      <PageHeader />
      <main className={`container max-w-xl ${styles.main}`}>
        <div>
        <div className={styles.progress}>
          {screen > 0 && <button type="button" onClick={() => window.history.back()}>戻る</button>}
          <span aria-label={`全${QUESTION_TOTAL}問のうち${number}問目`}>{number} / {QUESTION_TOTAL}</span>
        </div>
        <div className={styles.bar} aria-hidden="true"><span style={{ width: `${(number / QUESTION_TOTAL) * 100}%` }} /></div>

        {error && <p role="alert" className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 mb-4">{error}</p>}

        <form onSubmit={handleSubmit} onChangeCapture={handleFirstInteraction} className={styles.steps}>
          {name === 'place' && (
            <>
              <h1 className={styles.lead}>雨漏りの不安を、写真で相談。</h1>
              <Image className={styles.stain} src="/images/genba/tenjo-shimi.jpg" alt="雨漏りで天井板に黒いしみが出た和室の天井" width={900} height={600} sizes="(max-width: 640px) 100vw, 540px" priority />
              {heading(<>しみが出ているのは、<br />どこですか？</>)}
              <p className={styles.why}>当てはまる場所を、いくつでも選べます。</p>
              <div className={styles.optionsTwo} role="group" aria-label="しみが出ている場所（複数選べます）">
                {Object.values(LEAK_PLACES).map((place) => (
                  <button key={place} type="button" aria-pressed={places.includes(place)} onClick={() => { handleFirstInteraction(); setPlaces((current) => current.includes(place) ? current.filter((p) => p !== place) : [...current, place]); }}>
                    <span className={styles.box} aria-hidden="true"><Check size={15} strokeWidth={3} /></span>{place}
                  </button>
                ))}
              </div>
              <button type="button" className={styles.submit} disabled={places.length === 0} onClick={() => goTo(screen + 1)}>{places.length === 0 ? '場所を選んでください' : places.length === 1 ? 'この場所で進む' : `この${places.length}か所で進む`}</button>
              <div className={styles.badges}>
                <span><Check size={14} aria-hidden="true" /> 診断0円</span>
                <span><Check size={14} aria-hidden="true" /> 名前入力不要</span>
              </div>
            </>
          )}

          {name === 'when' && (
            <>
              {heading(<>濡れるのは、<br />どんな時ですか？</>)}
              <p className={styles.why}>雨水か、ほかの水かを見分ける手がかりにします。</p>
              {choices(Object.keys(WHEN_NOTE), leakWhen, setLeakWhen)}
            </>
          )}

          {name === 'age' && (
            <>
              {heading(<>建物は、<br />築何年くらいですか？</>)}
              <p className={styles.why}>傷みやすい場所を考える手がかりにします。</p>
              {choices(BUILDING_AGES, customerBuildingAge, setCustomerBuildingAge)}
            </>
          )}

          {name === 'repair' && (
            <>
              {heading(<>前に直したことは<br />ありますか？</>)}
              <p className={styles.why}>直した場所と、水の入口が違うことがあるためです。</p>
              {choices(REPAIRS, repaired, setRepaired)}
            </>
          )}

          {name === 'hint' && (
            <>
              {heading(<>先に見る場所は、<br />この{spots.length}つです。</>)}
              <p className={styles.why}>「{places.join('・')}」という答えから出した、確認の順番です。原因を決めるものではありません。</p>
              <LeakSpots spots={spots} />
              <p className={styles.say}>
                {WHEN_NOTE[leakWhen]}
                {repaired === '直したのに、また出た' && <><br />直しても出るなら、別の入口が残っていないかを確かめます。</>}
              </p>
              <button type="button" className={styles.submit} onClick={() => goTo(screen + 1)}><span>写真でしぼり込む</span><ArrowRight size={19} aria-hidden="true" /></button>
            </>
          )}

          {name === 'photo' && (
            <>
              {heading(<>しみを枠に入れて、<br />1枚撮ってください。</>)}
              <p className={styles.why}>斜めからでも、暗くてもかまいません。</p>
              {images.length === 0 && (
                <figure className={styles.example}>
                  <Image src="/images/genba/izumi-tenjo.jpg" alt="雨漏りで傷んだ天井を、離れて撮った写真" width={1000} height={750} sizes="(max-width: 640px) 100vw, 540px" />
                  <i aria-hidden="true" />
                  <figcaption>撮り方の例</figcaption>
                </figure>
              )}
            </>
          )}
          {/* 写真の処理中に前の質問へ戻っても途中で消えないよう、画面を移っても外さず隠すだけにする */}
          <div hidden={name !== 'photo'}>
            <ImageUpload maxImages={3} images={images} onImagesChange={setImages} onBusyChange={setIsProcessingImages} />
          </div>
          {name === 'photo' && (
            <>
              {images.length > 0 ? (
                <>
          {/* 写真の枚数に応じて「AIが見られる範囲」が広がる案内(写真を入れたくなる仕組み) */}
          <div className={styles.depth}>
            <div className={styles.depthHead}>
              <span>いまの診断の詳しさ</span>
              <strong>{images.length >= 3 ? 'いちばん詳しい診断' : images.length === 2 ? '詳しい診断' : images.length === 1 ? '基本の診断' : '写真を選んでください'}</strong>
            </div>
            <div className={styles.depthBar} aria-hidden="true">
              {[0, 1, 2].map((i) => <span key={i} className={i < images.length ? styles.depthOn : undefined} />)}
            </div>
            <ul className={styles.depthList}>
              {[
                { n: 1, label: '1枚目：雨漏りの危険度の目安', hint: 'シミや濡れている所を近くで' },
                { n: 2, label: '2枚目：場所と広がりの確認', hint: '部屋のどこか分かるように離れて' },
                { n: 3, label: '3枚目：原因の候補を絞る', hint: '真上の天井・外壁・屋根など別の角度から' },
              ].map((it) => (
                <li key={it.n} className={images.length >= it.n ? styles.depthDone : undefined}>
                  {images.length >= it.n ? <Check size={14} aria-hidden="true" /> : <span className={styles.depthDot} aria-hidden="true" />}
                  <span>{it.label}<small>（{it.hint}）</small></span>
                </li>
              ))}
            </ul>
          </div>
                  <button type="button" disabled={isProcessingImages} className={styles.submit} onClick={() => goTo(screen + 1)}>{isProcessingImages ? '写真を準備しています…' : 'この写真で進む'}</button>
                </>
              ) : (
                <a href="https://lin.ee/ioKJtwL" target="_blank" rel="noopener noreferrer" onClick={() => trackLineClick('diagnosis_no_photo')} className={styles.noPhoto}>写真が手元にない時は、LINEで相談</a>
              )}
            </>
          )}

          {name === 'area' && (
            <>
              {heading(<>建物は、<br />どこにありますか？</>)}
              <p className={styles.why}>現地に行ける地域かどうかを、先にお伝えします。</p>
              <div className={styles.optionsTwo}>
                {KANSAI_PREFECTURES.map((item) => <button key={item} type="button" aria-pressed={prefecture === item} onClick={() => answer(() => { setOutsideKansai(false); setPrefecture(item); })}>{item}</button>)}
              </div>
              <div className={styles.options} style={{ marginTop: 9 }}>
                <button type="button" aria-pressed={outsideKansai} aria-expanded={outsideKansai} onClick={() => { setOutsideKansai(true); if (isKansai) setPrefecture(''); }}>関西以外</button>
              </div>
              {outsideKansai && (
                <select aria-label="都道府県" className={styles.select} value={prefecture} onChange={(e) => { const value = e.target.value; if (value) answer(() => setPrefecture(value)); }}>
                  <option value="">都道府県を選んでください</option>
                  {PREFECTURES.filter((p) => !KANSAI_PREFECTURES.includes(p)).map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              )}
              {outsideKansai && prefecture && <button type="button" className={styles.submit} onClick={() => goTo(screen + 1)}>{prefecture}で進む</button>}
              <button type="button" className={styles.skip} onClick={() => answer(() => { setOutsideKansai(false); setPrefecture(''); })}>答えずに進む</button>
            </>
          )}

          {name === 'contact' && (
            <>
              {heading(<>結果の受け取り方を<br />選んでください。</>)}
              {prefecture && <p className={styles.say}>{isKansai ? `${prefecture}は現地点検の対応エリアです。` : '関西エリア外のため、写真からのオンライン一次判定で対応します（現地点検は対象外の場合があります）。'}</p>}
              <div className={styles.options}>
                {([['none', 'LINEで受け取るだけ', '名前も電話番号もいりません。当社からの連絡はしません。'], ['phone', '電話の連絡もほしい', '結果はLINEで受け取れます。'], ['email', 'メールの連絡もほしい', '結果はLINEで受け取れます。']] as [Wish, string, string][]).map(([key, label, note]) => (
                  <button key={key} type="button" aria-pressed={contactWish === key} onClick={() => { handleFirstInteraction(); setError(''); setContactWish(key); }}><span>{label}<small>{note}</small></span></button>
                ))}
              </div>
              {contactWish === 'phone' && <label className="mt-4 block text-sm font-bold">電話番号<input type="tel" autoComplete="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className={styles.field} /></label>}
              {contactWish === 'email' && <label className="mt-4 block text-sm font-bold">メールアドレス<input type="email" autoComplete="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className={styles.field} /></label>}
              <button type="submit" disabled={!contactWish || images.length < 1 || isProcessingImages} className={styles.submit}><span>この写真で無料診断を頼む</span><ArrowRight size={19} aria-hidden="true" /></button>
              <p className={styles.delivery}>診断は無料。結果はLINEでお届けします。</p>
              <details className={styles.optional}>
                <summary>伝えておきたいことを書く<span>任意</span></summary>
                <div className="space-y-6 pt-5">
                {/* ① 雨漏りの状況（任意） */}
                <div>
                  <label htmlFor="leak-situation" className="block text-sm font-medium text-slate-700 mb-2">
                    気になっている症状・状況（任意）
                  </label>
                  <textarea
                    id="leak-situation"
                    value={leakSituation}
                    onChange={(e) => setLeakSituation(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-3 border border-cyan-200 rounded-lg field-control"
                    placeholder="例：先週の大雨のあと、2階の天井にシミが出てきた"
                  />
                </div>

                {/* ④ 他社見積の有無（「高い気がする」→ third-place 導線） */}
                <div>
                  <p id="has-quote-label" className="block text-sm font-medium text-slate-700 mb-2">
                    他社の見積もりはありますか？（任意）
                  </p>
                  <div role="radiogroup" aria-labelledby="has-quote-label" className="space-y-2">
                    {[
                      { value: '高い気がする', label: '見積もりがある（高い気がする）' },
                      { value: '適正か不明', label: '見積もりがある（適正か分からない）' },
                      { value: 'ない', label: 'まだ見積もりはない' },
                    ].map((opt) => (
                      <label key={opt.value} className="flex items-center gap-3 px-4 py-3 border border-cyan-200 rounded-lg cursor-pointer hover:bg-cyan-50 bg-white/80 transition-colors">
                        <input
                          type="radio"
                          name="hasQuote"
                          value={opt.value}
                          checked={hasQuote === opt.value}
                          onChange={(e) => setHasQuote(e.target.value)}
                          className="h-4 w-4 shrink-0 text-accent-dark"
                        />
                        <span className="text-sm text-slate-700">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                  {hasQuote === '高い気がする' && (
                    <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-900">
                      <p className="font-bold mb-1">見積もりが適正か、先に確認できます</p>
                      <p className="mb-3">他社の見積書を一次チェックし、必要工事と任意工事の分け方などを整理できます。当社施工を前提としない確認です。</p>
                      <a
                        href={THIRD_PLACE_QUOTE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center bg-amber-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-amber-700 transition-colors"
                      >
                        見積もりチェックを見る
                      </a>
                    </div>
                  )}
                </div>

                {/* ⑤ 希望 */}
                <div>
                  <p id="request-type-label" className="block text-sm font-medium text-slate-700 mb-2">
                    ご希望（任意）
                  </p>
                  <div role="radiogroup" aria-labelledby="request-type-label" className="space-y-2">
                    {[
                      { value: '無料一次判定', label: 'まずは無料の一次判定だけ' },
                      { value: '現地点検', label: '現地点検を希望（関西エリア）' },
                      { value: '見積確認', label: '他社見積の確認をしたい' },
                    ].map((opt) => (
                      <label key={opt.value} className="flex items-center gap-3 px-4 py-3 border border-cyan-200 rounded-lg cursor-pointer hover:bg-cyan-50 bg-white/80 transition-colors">
                        <input
                          type="radio"
                          name="requestType"
                          value={opt.value}
                          checked={requestType === opt.value}
                          onChange={(e) => setRequestType(e.target.value)}
                          className="h-4 w-4 shrink-0 text-accent-dark"
                        />
                        <span className="text-sm text-slate-700">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="customer-name" className="block text-sm text-slate-700 mb-2">お名前（任意）</label>
                      <input
                        id="customer-name"
                        autoComplete="name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-4 py-3 border border-cyan-200 rounded-lg field-control"
                        placeholder="お名前（任意）"
                      />
                    </div>
                    <div>
                      <label htmlFor="customer-address" className="block text-sm text-slate-700 mb-2">住所（任意・現地点検をご希望の場合）</label>
                      <input
                        id="customer-address"
                        autoComplete="street-address"
                        type="text"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        className="w-full px-4 py-3 border border-cyan-200 rounded-lg field-control"
                        placeholder="住所（任意・現地点検をご希望の場合）"
                      />
                    </div>
                  </div>
                </div>
              </details>
            </>
          )}
        </form>

        <p className={styles.note}>写真からの一次判定です。原因の確定には現地確認が必要です。</p>
        <div className={styles.policyLinks}>
          <Link href="/privacy" target="_blank">プライバシー</Link>
          <Link href="/terms" target="_blank">利用規約</Link>
        </div>
        </div>
      </main>
    </div>
  );
}
