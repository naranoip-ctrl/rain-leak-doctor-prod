"use client";

import * as React from "react";
import s from "./ApprovedLanding.module.css";

/**
 * Approved mobile design v3 converted to reusable React sections.
 * No requests, analytics SDKs, environment variables, or application data access here.
 * Use existing project URLs and analytics callbacks via props.
 * Original user-provided survey photos are served unchanged from public/.
 */
export type ContactTarget = {
  href: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
};
export type ContactConfig = {
  line: ContactTarget;
  phone: ContactTarget;
  photo?: ContactTarget;
};
export type LandingProps = { contact: ContactConfig };
export type CasesProps = LandingProps & { existingCases: React.ReactNode };

type SurveyImage = { src: string; label: string; alt: string; width: number; height: number; caption: string };
const ASSETS = "/images/approved-rain-leak-v3/";
const KITA_IMAGES: readonly SurveyImage[] = [
  {src: ASSETS+"kita-exterior-visible.webp", label:"通常写真", alt:"大阪市北区の外壁の通常写真。窓と室外機のある外壁面", width:2048,height:1536, caption:"外壁の状態"},
  {src: ASSETS+"kita-exterior-thermal.jpg", label:"赤外線画像", alt:"大阪市北区の外壁の赤外線画像。原画像の赤枠・温度分布を保持", width:640,height:512, caption:"温度分布"}
];
const INDOOR_IMAGES: readonly SurveyImage[] = [
  {src: ASSETS+"visible-ceiling-survey.jpg", label:"通常写真", alt:"室内の天井と壁の取り合い付近を撮影した通常写真", width:640,height:480, caption:"通常写真｜天井・壁の状態を確認"},
  {src: ASSETS+"thermal-ceiling-survey.jpg", label:"赤外線画像", alt:"同じ調査箇所の赤外線画像。天井と壁の取り合い付近の温度分布", width:640,height:480, caption:"赤外線画像｜周囲と異なる温度分布を確認"}
];

function ContactButton({kind,contact}:{kind:"line"|"phone";contact:ContactConfig}) {
  const target=contact[kind];
  const isLine=kind==="line";
  return <a href={target.href} onClick={target.onClick}
    target={isLine?"_blank":undefined} rel={isLine?"noopener noreferrer":undefined}
    className={[s.button,isLine?s["button-primary"]:s["button-secondary"]].join(" ")}>
    <svg className={s.icon} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={isLine?"M21 11a8.7 8.7 0 0 1-9 8.5 10 10 0 0 1-3-.5l-6 2 1.8-5A8.2 8.2 0 0 1 3 11a9 9 0 0 1 18 0Z":"M7.5 3H4.6C3.7 3 3 3.7 3 4.6A16.4 16.4 0 0 0 19.4 21c.9 0 1.6-.7 1.6-1.6v-2.9l-4.4-1.8-2 2a14 14 0 0 1-7.3-7.3l2-2L7.5 3Z"}/>
    </svg>
    <span className={s.label}>{isLine?"LINEで相談する":"電話で相談する"}</span>
    {isLine&&<svg className={[s.icon,s.arrow].join(" ")} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>}
  </a>;
}

/** Native dialog gives keyboard focus containment; Escape and explicit close both restore focus. */
class SurveyGallery extends React.Component<
 {idPrefix:string;mode:"pair"|"tabs";items:readonly SurveyImage[]},
 {active:number;zoom:number;failed:Record<string,boolean>}
> {
 state={active:this.props.mode==="tabs"?1:0,zoom:0,failed:{} as Record<string,boolean>};
 private dialog:HTMLDialogElement|null=null;
 private trigger:HTMLElement|null=null;
 private tabButtons:(HTMLButtonElement|null)[]=[];
 private previousOverflow:string|null=null;
 private close=()=>{this.dialog?.close();};
 private restore=()=>{
   if(this.previousOverflow!==null){document.body.style.overflow=this.previousOverflow;this.previousOverflow=null;}
   if(this.trigger?.isConnected)this.trigger.focus({preventScroll:true});
 };
 componentWillUnmount(){this.restore();}
 private open=(index:number,trigger:HTMLElement)=>{
   this.trigger=trigger;
   this.setState({zoom:index},()=>{
     if(this.dialog&&!this.dialog.open){
       this.previousOverflow=document.body.style.overflow;
       document.body.style.overflow="hidden";
       this.dialog.showModal();
     }
   });
 };
 private select=(index:number,focus=false)=>this.setState({active:index},()=>{
   if(focus)this.tabButtons[index]?.focus();
 });
 private onKey=(event:React.KeyboardEvent<HTMLButtonElement>,index:number)=>{
   const n=this.props.items.length;
   const next=event.key==="Home"?0:event.key==="End"?n-1:event.key==="ArrowRight"?(index+1)%n:event.key==="ArrowLeft"?(index+n-1)%n:null;
   if(next!==null){event.preventDefault();this.select(next,true);}
 };
 private image=(item:SurveyImage)=>this.state.failed[item.src]
   ? <p className={s["image-load-error"]}>画像を読み込めませんでした。</p>
   : <img src={item.src} alt={item.alt} width={item.width} height={item.height} loading="lazy" decoding="async"
       onError={()=>this.setState(({failed})=>({failed:{...failed,[item.src]:true}}))}/>;
 render(){
   const {items,mode,idPrefix}=this.props;
   const zoom=items[this.state.zoom];
   return <div>
     {mode==="pair"?<div className={s["exterior-comparison"]} aria-label="大阪市北区の外壁：通常写真と赤外線画像">
       {items.map((item,index)=><figure key={item.src}>
         <button type="button" className={s["case-image-button"]} aria-label={item.label+"を拡大"}
           onClick={event=>this.open(index,event.currentTarget)}>
           {this.image(item)}<span className={s["zoom-hint"]} aria-hidden="true">＋</span>
         </button>
         <figcaption><span className={s["image-label"]}>{item.label}</span><span className={s["image-sub-label"]}>{item.caption}</span></figcaption>
       </figure>)}
     </div>:<div>
       <div className={s["compare-tabs"]} role="tablist" aria-label="通常写真と赤外線画像の切替">
         {items.map((item,index)=><button type="button" key={item.src}
           ref={node=>{this.tabButtons[index]=node;}}
           id={idPrefix+"-tab-"+index} aria-controls={idPrefix+"-panel-"+index}
           role="tab" aria-selected={this.state.active===index} tabIndex={this.state.active===index?0:-1}
           className={[s["compare-tab"],this.state.active===index?s["is-active"]:""].join(" ")}
           onClick={()=>this.select(index)} onKeyDown={event=>this.onKey(event,index)}>{item.label}</button>)}
       </div>
       <div className={s["compare-stage"]}>
         {items.map((item,index)=><figure key={item.src} className={s["compare-panel"]}
           role="tabpanel" id={idPrefix+"-panel-"+index} aria-labelledby={idPrefix+"-tab-"+index}
           hidden={this.state.active!==index} tabIndex={0}>
           {this.image(item)}<figcaption>{item.caption}</figcaption>
         </figure>)}
       </div>
     </div>}
     <dialog ref={node=>{this.dialog=node;}} className={s["image-dialog"]}
       aria-labelledby={idPrefix+"-zoom-caption"} onClose={this.restore}
       onClick={event=>{
         if(event.target!==event.currentTarget)return;
         const r=event.currentTarget.getBoundingClientRect();
         if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)this.close();
       }}>
       <div className={s["image-dialog-head"]}>
         <p id={idPrefix+"-zoom-caption"}>{zoom.alt}</p>
         <button type="button" className={s["image-dialog-close"]} aria-label="写真の拡大表示を閉じる" onClick={this.close}>×</button>
       </div>
       {this.image(zoom)}
       <p className={s["image-dialog-note"]}>通常写真と赤外線画像は、補修前後を示すものではありません。赤外線画像の配色・赤枠はご提供の原画像のままです。</p>
     </dialog>
   </div>;
 }
}

export function ApprovedBrandMark(){return <span className={s.root}>
  <a className={s.brand} href="/" aria-label="雨漏りドクター ホームへ">
    <svg className={s["brand-mark"]} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10 12 2l9 8M5 9v12h14V9M9 21v-7h6v7"/></svg>
    <span>雨漏りドクター</span>
  </a>
</span>;}

export function ApprovedCases({contact,existingCases}:CasesProps){
 return <div className={s.root} data-approved-section="ApprovedCases">
<section aria-labelledby="cases-title" className={[s["section"], s["cases"]].join(" ")} id="cases"><div className={s["wrap"]}><div className={s["cases-heading"]}><div><p className={s["section-kicker"]}>{"施工・調査事例"}</p><h2 id="cases-title">{"写真で見る、"}<br />{"調査と施工の現場。"}</h2><p className={s["section-lead"]}>{"実際の調査画像と、これまでの施工事例をご紹介します。"}</p></div></div><article aria-labelledby="kita-case-title" className={[s["featured-case"], s["exterior-case"]].join(" ")} id="case-kita-thermal"><div className={s["exterior-heading"]}><div className={s["case-image-topline"]}><span className={s["case-type"]}>{"調査事例"}</span><span className={s["case-place"]}>{"大阪市北区"}</span></div><h3 id="kita-case-title">{"赤外線調査で"}<em>{"外壁の変化"}</em>{"を"}<br className={s["kita-mobile-break"]} />{"確認した事例"}</h3></div><SurveyGallery idPrefix="ald-kita" mode="pair" items={KITA_IMAGES} /><div className={s["exterior-body"]}><p className={s["pair-hint"]}>{"写真をタップすると、原画像を拡大して確認できます。"}</p><p className={s["case-description"]}>{"通常写真と赤外線画像を比較し、外壁面の一部に周囲と異なる温度分布を確認しました。"}</p><div className={s["exterior-price"]}><span>{"この事例の調査費"}</span><div><strong>{"150,000"}<small>{"円"}</small></strong><span className={s["case-tax"]}>{"（税込）"}</span></div></div><p className={s["case-evidence-note"]}>{"※温度分布の確認事例です。浸入口や修繕結果を示すものではありません。"}</p><p className={s["case-price-note"]}>{"※調査費の事例であり、修繕工事費ではありません。費用は対象範囲や建物条件により異なります。"}</p></div></article><details className={s["more-cases"]}><summary>室内の赤外線調査と、屋根・外壁の施工事例2件を見る</summary><div className={s["indoor-case-heading"]}><h3>{"室内の赤外線調査も"}</h3><span>{"通常写真と比較して確認"}</span></div><article aria-labelledby="thermal-case-title" className={s["featured-case"]} id="thermal-case"><div className={s["featured-visual"]}><div className={s["case-image-topline"]}><span className={s["case-type"]}>{"調査事例"}</span><span>{"実際の調査画像"}</span></div><SurveyGallery idPrefix="ald-indoor" mode="tabs" items={INDOOR_IMAGES} /><p className={s["compare-hint"]}>{"上のボタンで写真を切り替えて比較できます。"}</p></div><div className={s["featured-copy"]}><p className={s["case-eyebrow"]}>{"赤外線サーモグラフィ調査"}</p><h3 id="thermal-case-title">{"目では分かりにくい変化を、"}<br /><em>{"赤外線で確認。"}</em></h3><p className={s["case-description"]}>{"通常写真と赤外線画像を比較し、天井と壁の取り合い付近に、周囲と異なる温度分布を確認した調査事例です。"}</p><div className={s["case-price"]}><div><span>{"この事例の調査費"}</span><strong>{"55,000"}<small>{"円"}</small></strong></div><span className={s["case-tax"]}>{"税込"}</span></div><dl className={s["case-facts"]}><div><dt>{"確認した箇所"}</dt><dd>{"天井・壁の取り合い付近"}</dd></div><div><dt>{"掲載した記録"}</dt><dd>{"通常写真・赤外線画像"}</dd></div></dl><p className={s["case-evidence-note"]}>{"※写真は補修前後の比較ではありません。赤外線の温度差だけで、雨漏りの原因を断定するものではありません。"}</p><p className={s["case-price-note"]}>{"※55,000円はこの調査事例の費用です。修繕工事費は含みません。調査範囲・建物条件により料金は異なります。"}</p></div></article><div className={s["existing-header"]} id="existing-cases"><h3>{"これまでの施工事例"}</h3><span>{"屋根・外壁の修繕"}</span></div><div className={s["existing-slot"]}>{existingCases}</div></details><p className={s["genba-link"]}><a href="/genba">散水で漏れを再現した工場など、現場の写真記録を見る</a></p><div className={s["cases-cta"]}><p>{"気になる場所を、まずはご相談ください。"}</p><ContactButton kind="line" contact={contact} /></div></div></section>
</div>;
}

export function ApprovedProblems(){
 return <div className={s.root} data-approved-section="ApprovedProblems">
<section aria-labelledby="problems-title" className={s["section"]} id="problems"><div className={s["wrap"]}><p className={s["section-kicker"]}>{" ご相談いただける症状"}</p><h2 id="problems-title">{"こんな状態で、"}<br />{"困っていませんか？"}</h2><div className={s["problems"]}><article className={s["problem-card"]}><div className={s["problem-copy"]}><span className={s["problem-eyebrow"]}>{"原因不明"}</span><h3>{"調べても、"}<br />{"原因が分からない。"}</h3><p>{"これまでの調査内容を確認し、原因の候補を検証します。"}</p></div></article><article className={s["problem-card"]}><div className={s["problem-copy"]}><span className={s["problem-eyebrow"]}>{"再発"}</span><h3>{"直したのに、"}<br />{"また漏れている。"}</h3><p>{"補修履歴も踏まえて、対象症状と浸入経路を調べます。"}</p></div></article><article className={s["problem-card"]}><div className={s["problem-copy"]}><span className={s["problem-eyebrow"]}>{"アクセス困難"}</span><h3>{"高所や狭所で、"}<br />{"確認できない。"}</h3><p>{"建物の条件に合わせ、安全に調査できる方法を検討します。"}</p></div></article></div><p className={s["problem-footer"]}><svg aria-hidden="true" className={s["icon"]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M21 11a8.7 8.7 0 0 1-9 8.5 10 10 0 0 1-3-.5l-6 2 1.8-5A8.2 8.2 0 0 1 3 11a9 9 0 0 1 18 0Z"></path></svg>{"これまでの対応内容から、お聞かせください。"}</p></div></section>
</div>;
}

export function ApprovedProcess({contact}:LandingProps){
 return <div className={s.root} data-approved-section="ApprovedProcess">
<section aria-labelledby="process-title" className={[s["section"], s["process"]].join(" ")} id="process"><div className={[s["wrap"], s["process-grid"]].join(" ")}><div className={s["process-left"]}><p className={s["section-kicker"]}>{" 調査から報告まで"}</p><h2 id="process-title">{"調べた内容を、"}<br />{"次の判断につなげる。"}</h2><p className={s["section-lead"]}>{"原因の候補を検証し、写真とともに報告。"}<br />{"確認できたことと、未確認のことを分けます。"}</p><p className={s["visual-note"]}>{"赤外線の温度差だけで原因を特定せず、対象に応じて散水などで検証します。"}</p><div className={s["steps"]}><div className={s["step"]}><div className={s["step-icon"]}><svg aria-hidden="true" className={s["icon"]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg></div><p className={s["step-label"]}><small>{"01"}</small>{"症状・履歴を確認"}</p></div><div className={s["step"]}><div className={s["step-icon"]}><svg aria-hidden="true" className={s["icon"]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Z"></path></svg></div><p className={s["step-label"]}><small>{"02"}</small>{"原因の候補を検証"}</p></div><div className={s["step"]}><div className={s["step-icon"]}><svg aria-hidden="true" className={s["icon"]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h6"></path></svg></div><p className={s["step-label"]}><small>{"03"}</small>{"写真付きで報告"}</p></div></div></div><div className={s["process-right"]}><article className={s["report"]}><div className={s["report-top"]}><svg aria-hidden="true" className={s["icon"]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h6"></path></svg><h3>{"お渡しするのは、判断の材料。"}</h3></div><p className={s["sample-note"]}>{"報告書の見本／実案件ではありません（写真は別々の現場のもの）"}</p><div className={s["report-sheet"]}><div className={s["sheet-head"]}><b>{"原因特定調査 報告書"}</b><span>{"見本 S-01"}</span></div><div className={s["sheet-images"]}><img className={s["photo-window"]} src="/images/genba/tenjo-shimi.jpg" alt="雨漏りで天井板にしみが出た和室" width="900" height="600" decoding="async" loading="lazy" /><img className={s["photo-window"]} src="/images/genba/taisho-netsu.jpg" alt="室内の壁際を赤外線カメラで撮った画像" width="640" height="480" decoding="async" loading="lazy" /></div><div className={s["sheet-lines"]}><span>{"対象症状・調査位置"}</span><span>{"試験条件・写真"}</span><span>{"判定とその根拠"}</span><span>{"未確認事項"}</span></div></div><p className={s["report-summary"]}>{"確認・推定・未確認を分けて記録。"}<br />{"補修を検討するときの説明にも。"}</p><div className={s["report-bottom"]}><span>{"写真付き"}</span><span>{"症状番号で整理"}</span><span>{"調査のみも対応"}</span></div></article><p className={s["process-end"]}>{"工事は別契約。"}<span>{"まずは、調査だけのご依頼も可能です。"}</span></p><ContactButton kind="line" contact={contact} /><div className={s["payment-brief"]}><strong>{"一部特定の場合も、料金は事前に確認。"}</strong>{"すべて特定・一部特定・未特定。それぞれのお支払総額を、契約前に合意します。結果が出た後に、当社の判断だけで請求割合を変更しません。"}</div></div></div></section>
</div>;
}

