import s from './LeakSpots.module.css';

// 診断の途中で返す「先に見る場所」。答えた場所から、確認の順番を家の断面図で示す(原因の断定ではない)。
type Spot = { id: string; x: number; y: number; name: string; note: string };

const SPOT = {
  yane: { x: 112, y: 57, name: '真上の屋根', note: '瓦・板金・棟のずれや傷み' },
  noki: { x: 50, y: 98, name: '軒先と雨どい', note: '詰まりや、あふれた水の回り込み' },
  haikan: { x: 150, y: 162, name: '上の階の水まわり', note: '雨ではなく、配管の水もれの場合' },
  sash: { x: 72, y: 142, name: '窓枠のすき間', note: 'まわりの詰め物の切れ' },
  madoue: { x: 72, y: 111, name: '窓の上の外壁', note: 'ひびから入り、窓の上に出る場合' },
  kabe: { x: 72, y: 200, name: '外壁のひび・目地', note: '壁の中を通って室内へ出る場合' },
  toriai: { x: 250, y: 160, name: 'ベランダと壁の境目', note: '防水の立ち上がりの切れ' },
  yanekabe: { x: 250, y: 98, name: '屋根と壁のつなぎ目', note: '離れた所から水が回ってくる場合' },
  yuka: { x: 270, y: 164, name: 'ベランダの床', note: '防水のひび・はがれ' },
  haisui: { x: 304, y: 164, name: 'ベランダの排水口', note: '詰まりや、まわりのすき間' },
  tesuri: { x: 312, y: 128, name: '手すり壁の上', note: 'てっぺんのつなぎ目や穴' },
} as const;

const BY_PLACE: Record<string, (keyof typeof SPOT)[]> = {
  天井: ['yane', 'noki', 'haikan'],
  窓のまわり: ['sash', 'madoue', 'yanekabe'],
  壁: ['kabe', 'yanekabe', 'toriai'],
  ベランダの下: ['yuka', 'haisui', 'tesuri'],
};

/** 1か所なら3つ。複数なら、選んだ場所から順番に1つずつ取り、重なりを除いて4つまで。 */
export function leakSpots(places: string[]): Spot[] {
  const lists = places.map((place) => BY_PLACE[place] ?? []);
  const ids: (keyof typeof SPOT)[] = [];
  for (let i = 0; i < 3; i++) for (const list of lists) if (list[i] && !ids.includes(list[i])) ids.push(list[i]);
  return ids.slice(0, places.length > 1 ? 4 : 3).map((id) => ({ id, ...SPOT[id] }));
}

export function LeakSpots({ spots }: { spots: Spot[] }) {
  return (
    <>
      <div className={s.figure}>
        <svg viewBox="0 0 330 250" role="img" aria-label={`家の断面図。${spots.map((p, i) => `${i + 1}、${p.name}`).join('。')}`}>
          <g fill="none" stroke="#24483f" strokeWidth="3" strokeLinejoin="round">
            <path fill="#e9ede2" d="M40 98 160 28 280 98Z" />
            <path fill="#fbfaf5" d="M72 98H250V234H72Z" />
            <path d="M72 164H312V126M20 234H320" />
            <path stroke="#6f9183" strokeWidth="7" d="M72 116V146M250 186V216" />
            <path strokeWidth="2" d="M40 98v8h10v-8" />
          </g>
          <g fontSize="12" fill="#4c6055">
            <text x="142" y="136">2階</text>
            <text x="142" y="204">1階</text>
            <text x="262" y="194">ベランダ</text>
          </g>
          {spots.map((p, i) => (
            <g key={p.id}>
              <circle cx={p.x} cy={p.y} r="12" fill="#b4471c" stroke="#fff" strokeWidth="2" />
              <text x={p.x} y={p.y + 5} fill="#fff" fontSize="14" fontWeight="700" textAnchor="middle">{i + 1}</text>
            </g>
          ))}
        </svg>
      </div>
      <ol className={s.list}>
        {spots.map((p, i) => (
          <li key={p.id}><b aria-hidden="true">{i + 1}</b><span><strong>{p.name}</strong><small>{p.note}</small></span></li>
        ))}
      </ol>
    </>
  );
}
