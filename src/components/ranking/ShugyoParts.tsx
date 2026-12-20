import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaceAvatar } from '@/components/noble/FaceAvatar';
import { useChatTeacher } from '@/lib/chatTeacher';
import { usePortraitTone } from '@/lib/portraitTone';
import { TEACHERS, TEACHER_VOICE_ENABLED, teacherImage } from '@/lib/teachers';
import { SHUGYO_GROUP_LABEL, SHUGYO_STEPS, SUMI, type ShugyoStep } from '@/lib/shugyo';
import { YAMA_TINT, gyoArt, soArt, yamaArt } from '@/lib/shugyoArt';
import { rokujiOf, scoldLevelOf, scoldLine, type Rokuji } from '@/lib/shugyoLife';
import { GYO, GYO_KINDS, RYUGI_PASS, doneCounts, gyoView, type GyoKind, type GyoState } from '@/lib/gyo';

// 修行の道（ShugyoView.tsx）の部品（2026-12-17 ユーザー指示「出家のほうをもっとリッチなUIにしたい」「画像とかあるとよい」
// 「サボってると先生に怒られるようにしよう」「どの修行に挑戦するかは自分で決められる」）。決まりは lib/gyo.ts・lib/shugyoLife.ts。

const SERIF = { fontFamily: '"Noto Serif JP", "Yu Mincho", serif' };
const CARD = 'mt-3 rounded-2xl border border-rw-rule bg-rw-paper';
const shortGroup = (s: ShugyoStep) => SHUGYO_GROUP_LABEL[s.group].replace(/（.*）/, '');

/** 飾りの絵。読めないときは何も出さない */
function Art({ src, className, width, height }: { src: string; className: string; width: number; height: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return <img src={src} alt="" width={width} height={height} decoding="async" onError={() => setFailed(src)} className={className} />;
}

/** いまの段（段のまとまりごとの僧の姿）と、師の言葉 */
export function NowCard({ cur, idle }: { cur: ShugyoStep; idle: number | null }) {
  return (
    <div className="rounded-2xl border-2 px-4 py-3" style={{ borderColor: SUMI, background: 'var(--rw-paper)' }} data-testid="shugyo-now">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-rw-ink-soft">
          {SHUGYO_STEPS.length}段のうち {cur.n}段目
        </p>
        <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black text-white" style={{ background: SUMI }}>
          {shortGroup(cur)}
        </span>
      </div>
      <div className="mt-1 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[24px] font-black text-rw-ink leading-tight" style={SERIF}>
            {cur.name}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-rw-ink">{cur.note}</p>
        </div>
        <Art src={soArt(cur.n)} width={112} height={112} className="h-[112px] w-[112px] shrink-0 rounded-xl border border-rw-rule object-cover" />
      </div>
      <ShiBubble idle={idle} />
    </div>
  );
}

function Bar({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div className="mt-2">
      <div className="flex items-baseline justify-between gap-2 text-[12px] font-bold">
        <span>{label}</span>
        <span className="shrink-0" style={{ color: pct >= 1 ? DONE : SUMI }}>
          {value}
        </span>
      </div>
      <div className="mt-0.5 h-2 rounded-full overflow-hidden" style={{ background: 'rgba(91,74,107,.15)' }} role="progressbar" aria-label={label} aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: pct >= 1 ? DONE : SUMI }} />
      </div>
    </div>
  );
}
const DONE = '#3f7d5c';

/** 次の段に上がるには：単語の点数と、自分で選んだ修行。修行を選ぶのも、進みを見るのもここ */
export function NextStepCard({
  cur,
  next,
  score,
  gyo,
  onStart,
}: {
  cur: ShugyoStep;
  next: { step: ShugyoStep; need: number; needGyo: boolean } | null;
  score: number;
  gyo: GyoState;
  onStart: (k: GyoKind) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const k = gyo.cur?.k ?? null;
  const v = gyoView(gyo);
  const cnt = doneCounts(gyo);
  const done = GYO_KINDS.filter((x) => cnt[x] > 0).map((x) => `${GYO[x].name} ${cnt[x]}`);
  const pick = (to: GyoKind) => {
    if (k && k !== to && !window.confirm(`${GYO[k].name}をやめて、${GYO[to].name}に替えますか？\n${GYO[k].name}の進みは消えます。`)) return;
    setChoosing(false);
    if (k !== to) onStart(to);
  };
  return (
    <section className={`${CARD} px-4 py-3`} style={{ borderTop: `3px solid ${SUMI}` }} aria-label="次の段に上がるには" data-testid="shugyo-next">
      {next ? (
        <>
          <h2 className="text-[13px] font-bold leading-snug">
            次の段「
            <span className="text-[15px] font-black" style={SERIF}>
              {next.step.name}
            </span>
            」に上がるには
          </h2>
          <Bar
            label="単語の点数"
            value={next.need > 0 ? `あと ${next.need} 点` : '足りている'}
            pct={next.need > 0 ? Math.max(0, (score - cur.minScore) / (next.step.minScore - cur.minScore)) : 1}
          />
          <Bar
            label={next.needGyo && k ? `修行・${GYO[k].name}（${GYO[k].yomi}）` : '修行'}
            value={!next.needGyo ? 'やり遂げた' : v ? `${v.n} / ${v.goal}${v.unit}` : 'まだ選んでいない'}
            pct={!next.needGyo ? 1 : v ? v.n / v.goal : 0}
          />
          {!next.needGyo ? (
            <p className="mt-2.5">
              <GoLink to="/?mode=word" label="単語クイズへ" />
            </p>
          ) : k && !choosing ? (
            <div className="mt-2 text-[12.5px] leading-relaxed">
              <p>{GYO[k].how}</p>
              {k === 'ryugi' && (gyo.exam?.n ?? 0) > 0 && (
                <p className="font-bold" style={{ color: SUMI }}>
                  ここまで {gyo.exam?.ok}問正解（{RYUGI_PASS}問以上で及第）。
                </p>
              )}
              {k === 'ryugi' && gyo.lastExam && !gyo.lastExam.pass && <p className="text-rw-ink-soft">前の竪義は {gyo.lastExam.ok}問正解で落第。</p>}
              <p className="mt-0.5 text-[11.5px] text-rw-ink-soft">{GYO[k].what}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <GoLink to={GYO[k].link} label={GYO[k].linkLabel} />
                <button type="button" onClick={() => setChoosing(true)} className="min-h-[44px] rounded-lg border border-rw-rule px-3 text-[12.5px] font-black">
                  ほかの修行に替える
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2">
              <p className="text-[12.5px]">4つの中から1つ選んで、やり遂げます。</p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {GYO_KINDS.map((x) => (
                  <button
                    key={x}
                    type="button"
                    onClick={() => pick(x)}
                    aria-pressed={k === x}
                    className="flex min-h-[92px] flex-col rounded-xl border-2 px-2.5 py-2 text-left"
                    style={{ borderColor: k === x ? SUMI : 'var(--rw-rule)' }}
                  >
                    <Art src={gyoArt(x)} width={160} height={90} className="mb-1.5 aspect-video h-auto w-full rounded-lg object-cover" />
                    <span className="flex items-center gap-1.5">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-black text-white" style={{ background: SUMI, ...SERIF }} aria-hidden>
                        {GYO[x].name[0]}
                      </span>
                      <span className="leading-none">
                        <span className="block text-[9.5px] font-bold text-rw-ink-soft">{GYO[x].yomi}</span>
                        <span className="text-[16px] font-black" style={SERIF}>
                          {GYO[x].name}
                        </span>
                      </span>
                    </span>
                    <span className="mt-1 block text-[11.5px] leading-snug">{GYO[x].how}</span>
                  </button>
                ))}
              </div>
              {choosing && (
                <button type="button" onClick={() => setChoosing(false)} className="mt-1 min-h-[40px] text-[12.5px] font-black underline underline-offset-4">
                  替えずに戻る
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="text-[14px] font-black" style={SERIF}>
          修行の道をきわめた
        </p>
      )}
      {done.length > 0 && (
        <p className="mt-2.5 border-t border-rw-rule pt-2 text-[12px]" data-testid="shugyo-done">
          <span className="font-bold text-rw-ink-soft">やり遂げた修行　</span>
          {done.join('・')}
        </p>
      )}
    </section>
  );
}

function GoLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex items-center min-h-[44px] rounded-lg px-4 text-[13px] font-black text-white" style={{ background: SUMI }}>
      {label} ›
    </Link>
  );
}

/** 師（選んでいる先生）の一言。休むほど叱られる */
function ShiBubble({ idle }: { idle: number | null }) {
  const [teacher] = useChatTeacher();
  const [tone] = usePortraitTone();
  if (!TEACHER_VOICE_ENABLED || idle === null) return null;
  const lv = scoldLevelOf(idle);
  const t = TEACHERS[teacher];
  const seed = new Date().getDate();
  const angry = lv >= 2;
  return (
    <div className="mt-3 flex items-start gap-2" data-testid="shugyo-shi">
      <div className="relative shrink-0 mt-4">
        <FaceAvatar src={teacherImage(teacher, tone)} size={40} alt={t.name} />
        {angry && (
          <span
            className="absolute -right-2 -top-2 rounded-full px-1 text-[11px] font-black text-white leading-[18px]"
            style={{ background: lv >= 4 ? '#a3241b' : '#c0563d' }}
            aria-hidden
          >
            {lv >= 4 ? '喝' : '怒'}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-[10.5px] font-bold text-rw-ink-soft">師・{t.name}</p>
        <p
          className="mt-0.5 rounded-2xl rounded-tl-md border px-3 py-2 text-[13px] leading-relaxed"
          style={
            angry
              ? { borderColor: '#c0563d', background: '#fbece7', color: '#7a2a1c', fontWeight: lv >= 4 ? 900 : 700 }
              : { borderColor: 'var(--rw-rule)', background: 'var(--rw-paper)' }
          }
        >
          {scoldLine(idle, seed)}
        </p>
      </div>
    </div>
  );
}

const SKY: Record<Rokuji['sky'], [string, string]> = {
  dawn: ['#f3c9a4', '#d6e4ee'],
  day: ['#bcdcf1', '#e7f1f6'],
  dusk: ['#8a6fa0', '#f0b27a'],
  night: ['#141c33', '#33405f'],
};
const NODE_Y = (i: number) => 405 - i * 22;
const NODE_X = (i: number) => 170 + 88 * Math.sin(i * 0.85);

/** まとまりの名を道の左に書く段（右に書くと道や僧の絵に重なる段）。ほかは右 */
const NAME_LEFT: readonly number[] = [1, 11];

/** 山道の絵：16段を山の上の寺へ登る道に並べる。空の色は今の六時 */
function MountainArt({ curN, sel, onSel, sky }: { curN: number; sel: number; onSel: (n: number) => void; sky: Rokuji['sky'] }) {
  const pts = SHUGYO_STEPS.map((s, i) => ({ s, x: NODE_X(i), y: NODE_Y(i) }));
  const line = (to: number) => pts.slice(0, to).map((p) => `${p.x},${p.y}`).join(' ');
  const night = sky === 'night';
  const [top, bottom] = SKY[sky];
  const tint = YAMA_TINT[sky];
  const named = new Set<string>();
  return (
    <svg viewBox="0 0 340 430" className="w-full h-auto block" role="group" aria-label="修行の山道">
      <defs>
        <linearGradient id="shugyo-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="340" height="430" fill="url(#shugyo-sky)" />
      <polygon points="-10,430 -10,250 60,130 186,60 290,130 350,250 350,430" fill={night ? '#2f4436' : '#7f9d6c'} />
      {/* 寺の下の端が、いちばん上の段のすぐ上に来る位置と大きさ */}
      <image href={yamaArt(sky)} x="-2" y="-38" width="376" height="470" preserveAspectRatio="none" />
      {tint && <rect width="340" height="430" fill={tint.color} opacity={tint.opacity} style={{ mixBlendMode: 'multiply' }} />}
      {night && (
        <g fill="#fff">
          <path d="M296 22 A12 12 0 1 1 284.5 37.4 A10.5 10.5 0 0 0 296 22 Z" fill="#f6efc9" />
          {[[40, 30], [90, 62], [128, 18], [236, 22], [24, 74], [150, 44], [318, 76]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" opacity=".85" />
          ))}
        </g>
      )}
      <polyline points={line(pts.length)} fill="none" stroke={night ? '#8d7b60' : '#d9c39a'} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={line(curN)} fill="none" stroke={SUMI} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map(({ s, x, y }) => {
        const head = !named.has(s.group);
        named.add(s.group);
        const done = s.n < curN;
        const here = s.n === curN;
        const picked = s.n === sel;
        const right = !NAME_LEFT.includes(s.n);
        return (
          <g
            key={s.n}
            role="button"
            tabIndex={0}
            aria-label={`${s.n}段目 ${s.name}${here ? '（いま）' : done ? '（済み）' : ''}`}
            aria-pressed={picked}
            onClick={() => onSel(s.n)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSel(s.n);
              }
            }}
            style={{ cursor: 'pointer', outline: 'none' }}
          >
            <circle cx={x} cy={y} r="16" fill="transparent" />
            {head && (
              <text x={right ? x + 16 : x - 16} y={y + 4} textAnchor={right ? 'start' : 'end'} fontSize="10.5" fontWeight="900" fill={night ? '#e9e4f2' : '#2b2433'} stroke={night ? '#141c33' : '#f7f3ea'} strokeWidth="3" paintOrder="stroke">
                {shortGroup(s)}
              </text>
            )}
            <circle cx={x} cy={y} r={picked ? 9 : 7} fill={done || here ? SUMI : '#f7f3ea'} stroke={picked ? '#cfa548' : SUMI} strokeWidth={picked ? 3 : 2} />
            {done && <path d={`M${x - 3.2} ${y} l2.3 2.4 l4.2 -4.6`} stroke="#fff" strokeWidth="1.8" fill="none" />}
          </g>
        );
      })}
      {/* いまいる所の僧 */}
      {(() => {
        const p = pts[curN - 1];
        return (
          <g transform={`translate(${p.x} ${p.y - 12})`} pointerEvents="none" aria-hidden>
            <ellipse cx="0" cy="11" rx="9" ry="2.5" fill="#000" opacity=".2" />
            <path d="M-8 10 L-5 -6 Q0 -9 5 -6 L8 10 Z" fill={SUMI} />
            <path d="M-5 -6 L2 9 L5 -6" fill="#8c6a3c" opacity=".9" />
            <circle cx="0" cy="-11" r="5" fill="#f1d9b5" stroke="#6b5440" strokeWidth=".8" />
          </g>
        );
      })()}
    </svg>
  );
}

/** 今の六時（1分ごとに見直す） */
function useRokuji(): Rokuji {
  const now = () => {
    const d = new Date();
    return rokujiOf(d.getHours() + d.getMinutes() / 60);
  };
  const [r, setR] = useState(now);
  useEffect(() => {
    const t = window.setInterval(() => setR(now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return r;
}

/** 山道：絵 → 今の勤行の時刻 → 選んだ段の説明（はじめは次の段。最後の段では、押すまで出さない） */
export function ShugyoMountain({ cur, score, done }: { cur: ShugyoStep; score: number; done: number }) {
  const r = useRokuji();
  const [sel, setSel] = useState<number | null>(null);
  const s = SHUGYO_STEPS[(sel ?? cur.n + 1) - 1];
  return (
    <section className={`${CARD} overflow-hidden`} aria-label="修行の山道">
      <MountainArt curN={cur.n} sel={s?.n ?? cur.n} onSel={setSel} sky={r.sky} />
      <details className="border-t border-rw-rule px-4 py-1 text-[12px] leading-relaxed" data-testid="shugyo-rokuji">
        <summary className="min-h-[32px] cursor-pointer py-1">
          <span className="text-[14px] font-black" style={{ ...SERIF, color: SUMI }}>
            {r.name}
          </span>
          <span className="text-rw-ink-soft">
            （{r.yomi}）　{r.text}
          </span>
        </summary>
        <p className="pb-1.5">
          寺では一昼夜を六つ（晨朝・日中・日没・初夜・中夜・後夜）に分けて、そのたびに経を読んだ。{r.name}は{r.koku}。
          {r.rei && (
            <>
              <br />
              <span style={SERIF}>「{r.rei.t}」</span>
              <span className="text-rw-ink-soft">（{r.rei.src}）</span>
            </>
          )}
        </p>
      </details>
      {s && <StepInfo s={s} cur={cur} score={score} done={done} />}
    </section>
  );
}

function StepInfo({ s, cur, score, done }: { s: ShugyoStep; cur: ShugyoStep; score: number; done: number }) {
  const left = [s.minScore > score ? `あと ${s.minScore - score} 点` : '', s.n - 1 > done ? `修行あと ${s.n - 1 - done} つ` : ''].filter(Boolean).join('・');
  return (
    <div className="border-t border-rw-rule px-4 py-2.5" aria-live="polite" data-testid="shugyo-step">
      <p className="flex items-baseline justify-between gap-2 text-[11px] font-bold text-rw-ink-soft">
        <span>
          {s.n}段目・{SHUGYO_GROUP_LABEL[s.group]}
        </span>
        <span className="shrink-0" style={{ color: SUMI }}>
          {s.n === cur.n ? 'いまの段' : s.n < cur.n ? '済み' : left}
        </span>
      </p>
      <p className="text-[17px] font-black leading-tight" style={SERIF}>
        {s.name}
      </p>
      <p className="mt-0.5 text-[12.5px] leading-relaxed">{s.note}</p>
    </div>
  );
}
