import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { JOSEI_PORTRAITS_READY, STAGES, TIER_TONE, rankFullName } from '@/lib/nobleData';
import { NYOBO } from '@/lib/kanshokuData';
import { JOSEI_ERAS, JOSEI_NOTES } from '@/lib/kanshokuJoseiData';
import { JOSEI_KEITO, joseiCell } from '@/lib/kanshokuJosei';
import { readMyStage } from '@/lib/myStage';
import { useStageFace } from '@/lib/stageFace';
import { JoseiKaisetsu } from './JoseiKaisetsu';

// 宮仕えの道の位階表（/kanni。姿が宮仕えの道のとき）。縦＝21段の位（上が正一位）、横＝後宮の司ごとの女官と后妃。
// 史実との違いの注（JOSEI_NOTES）は、ここの表の下に1か所だけ置く（計画の決定 G）。
const ROWS = [...STAGES].sort((a, b) => b.n - a.n);
const SERIF = { fontFamily: '"Noto Serif JP", serif' };

export function KanniTableJosei() {
  const myN = useMemo(() => readMyStage().n, []);
  const faceOf = useStageFace();
  const [focus, setFocus] = useState<{ name: string; n: number } | null>(null);
  const { hash } = useLocation();
  const boxRef = useRef<HTMLDivElement>(null);
  // 開いたら、指定の段（#kanni-N）か今の段まで表の中だけを送る
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : `kanni-${myN}`;
    const frame = requestAnimationFrame(() => {
      const box = boxRef.current;
      const row = document.getElementById(id);
      if (!box || !row || !box.contains(row)) return;
      const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      box.scrollTop = Math.max(0, top - box.clientHeight / 2 + row.offsetHeight / 2);
      box.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, myN]);

  return (
    <div className="min-h-dvh bg-rw-bg pb-40">
      <div className="max-w-2xl mx-auto px-4 pt-4">
        <div className="flex items-center gap-3 mb-3">
          <Link to="/stats" className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border-2 border-rw-ink text-rw-ink font-black" aria-label="学習履歴へ戻る">
            ←
          </Link>
          <div>
            <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">位階と女官・后妃</p>
            <h1 className="text-lg font-black text-rw-ink" style={SERIF}>位階表</h1>
          </div>
        </div>
        <p className="text-[12px] leading-relaxed text-rw-ink-soft mb-3">
          縦に位（くらい）、横に後宮の司をとって、女官の職と后妃を並べた表です。女官の段は、おもに律令の「禄令」が決めた准位によります。
          職をタップすると説明が出ます。
        </p>

        <div className="mb-4 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px]">
          {JOSEI_ERAS.map((e) => {
            const tone = TIER_TONE[STAGES[e.from - 1].era];
            return (
              <span key={e.name} className="inline-flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full border font-bold" style={{ color: tone.fg, borderColor: tone.fg, background: tone.bg }}>{e.name}</span>
                <span className="text-rw-ink-soft">
                  {rankFullName(STAGES[e.from - 1].rank)}{e.to > e.from ? `〜${rankFullName(STAGES[e.to - 1].rank)}` : ''}
                </span>
              </span>
            );
          })}
        </div>

        <p className="text-[11px] text-rw-ink-soft mb-1.5">表は横にも送れます。</p>
        <div ref={boxRef} data-testid="kanni-josei" className="-mx-4 sm:mx-0 overflow-auto border-y sm:border sm:rounded-xl border-rw-rule bg-rw-paper" style={{ maxHeight: '72vh' }}>
          <table className="border-separate text-left" style={{ borderSpacing: 0 }}>
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-30 bg-rw-paper border-b-2 border-r border-rw-rule px-2 py-1.5 text-[11px] font-black text-rw-ink" style={{ minWidth: 88 }}>位</th>
                {JOSEI_KEITO.map((k, i) => (
                  <th
                    key={k.id}
                    scope="col"
                    className="sticky top-0 z-20 border-b-2 border-rw-rule px-1.5 py-1.5 text-center align-bottom"
                    style={{ minWidth: 84, background: i % 2 ? 'var(--rw-paper)' : 'var(--rw-bg)' }}
                  >
                    <span className="block text-[11px] font-black leading-tight text-rw-ink">{k.name}</span>
                    <span className="block text-[9px] font-bold leading-tight text-rw-ink-soft mt-0.5">{k.note}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((s) => {
                const mine = s.n === myN;
                const face = faceOf(s);
                return (
                  <tr key={s.n} id={`kanni-${s.n}`}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-b border-r border-rw-rule px-2 py-1 align-middle"
                      style={{ background: mine ? 'var(--rw-primary-soft)' : 'var(--rw-paper)', borderLeft: `4px solid ${face.tone.fg}` }}
                    >
                      <span className="block text-[12.5px] font-black text-rw-ink whitespace-nowrap" style={SERIF}>{rankFullName(s.rank)}</span>
                      <span className="flex items-center gap-1 mt-0.5">
                        <span className="text-[9px] font-bold" style={{ color: face.tone.fg }}>{face.era}</span>
                        {mine && <span className="text-[9px] font-black px-1.5 rounded-full" style={{ background: 'var(--rw-primary)', color: '#fff' }}>いま</span>}
                      </span>
                    </th>
                    {JOSEI_KEITO.map((k, i) => (
                      <td
                        key={k.id}
                        className="border-b border-rw-rule px-1 py-1 text-center align-middle"
                        style={{ background: mine ? 'var(--rw-primary-soft)' : i % 2 ? 'var(--rw-paper)' : 'var(--rw-bg)' }}
                      >
                        <span className="flex flex-col items-center gap-0.5">
                          {joseiCell(s.n, k.id).map((name) => {
                            const on = focus?.name === name && focus.n === s.n;
                            return (
                              <button
                                key={name}
                                type="button"
                                onClick={() => setFocus(on ? null : { name, n: s.n })}
                                aria-pressed={on}
                                className="px-1.5 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap"
                                style={{
                                  borderColor: on ? 'var(--rw-primary)' : 'var(--rw-rule)',
                                  background: on ? 'var(--rw-primary-soft)' : 'var(--rw-paper)',
                                  color: on ? 'var(--rw-primary)' : 'var(--rw-ink)',
                                }}
                              >
                                {name}
                              </button>
                            );
                          })}
                        </span>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h2 className="mt-6 mb-2 text-base font-black text-rw-ink" style={SERIF}>史実との違い</h2>
        <ul data-testid="josei-notes" className="space-y-2 list-disc pl-5">
          {JOSEI_NOTES.filter((x) => !x.needsArt || JOSEI_PORTRAITS_READY).map((x) => (
            <li key={x.text} className="text-[12px] leading-relaxed text-rw-ink-soft">{x.text}</li>
          ))}
        </ul>

        <h2 className="mt-6 mb-2 text-base font-black text-rw-ink" style={SERIF}>区分の呼び名</h2>
        <dl className="space-y-2">
          {JOSEI_ERAS.map((e) => (
            <div key={e.name}>
              <dt className="text-[12px] font-black text-rw-ink">{e.name}</dt>
              <dd className="text-[12px] leading-relaxed text-rw-ink-soft">{e.text}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-6 mb-2 text-base font-black text-rw-ink" style={SERIF}>女房の呼び名</h2>
        <p className="text-[12px] leading-relaxed text-rw-ink-soft mb-2">{NYOBO.summary}</p>
        <ul className="space-y-1">
          {NYOBO.names.map((x) => (
            <li key={x.name} className="text-[12px] leading-relaxed text-rw-ink"><b>{x.name}</b>：<span className="text-rw-ink-soft">{x.text}</span></li>
          ))}
        </ul>
      </div>

      {focus && (
        <div className="fixed inset-x-0 bottom-0 z-40" aria-live="polite">
          <div className="max-w-2xl mx-auto m-2 rounded-2xl border-2 border-rw-ink bg-rw-paper px-4 py-3 shadow-lg max-h-[55dvh] overflow-y-auto flex items-start gap-2">
            <div className="flex-1 min-w-0"><JoseiKaisetsu name={focus.name} n={focus.n} /></div>
            <button type="button" onClick={() => setFocus(null)} aria-label="閉じる" className="shrink-0 w-7 h-7 rounded-full border-2 border-rw-ink text-[12px] font-black">✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
