import { JOSEI_PORTRAITS_READY, STAGES, TIER_TONE, PART_LABEL, joseiArtKey, portraitForStage, rankFullName, type PartKey, type Stage, type StageDisplay } from './nobleData';
import { displayPost, usePostChanges } from './kanshoku';
import { joseiDisplay, joseiStage } from './kanshokuJosei';
import { JOSEI_PART_LABEL } from './kanshokuJoseiData';
import { readSugata, type Sugata } from './sugata';

// 位階の段を画面に出すときの名前を、今の姿（sugata.ts）で1か所にまとめる（区分・官職・装束・肖像の説明）。
// 段・点数・位の名前・区分の色（TIER_TONE）は共通。出世絵巻のように STAGES をそのまま並べる画面もこれを通す。
export type StageFace = {
  sugata: Sugata;
  /** 区分の呼び名（殿上人 ／ 内命婦 など） */
  era: string;
  post: string;
  display: StageDisplay;
  partLabel: Record<PartKey, string>;
  tone: (typeof TIER_TONE)[Stage['era']];
  portraitLabel: string;
  portraitNote: string;
};

export function stageFace(stage: Stage, sugata: Sugata = readSugata()): StageFace {
  const post = displayPost(stage, sugata);
  const tone = TIER_TONE[stage.era];
  if (sugata === 'miyazukae') {
    const display = joseiDisplay(stage.n, post);
    return {
      sugata, era: joseiStage(stage.n).era, post, display, partLabel: JOSEI_PART_LABEL, tone,
      portraitLabel: `${rankFullName(stage.rank)} ・ ${post}`,
      portraitNote: [display.head, display.robe, display.train, display.item, display.belt].filter((x) => x !== 'なし').join('・'),
    };
  }
  const p = portraitForStage(stage.n);
  return { sugata, era: stage.era, post, display: stage.display, partLabel: PART_LABEL, tone, portraitLabel: p.label, portraitNote: p.note };
}

/** 自分の肖像・丸い顔に使う、宮仕えの道の絵の名前（nobleData.ts の joseiArtKey）。殿上の道なら null */
export function myJoseiArt(n: number): string | null {
  if (!JOSEI_PORTRAITS_READY || readSugata() !== 'miyazukae') return null;
  return joseiArtKey(n, displayPost(STAGES[n - 1] ?? STAGES[0], 'miyazukae'));
}

/** 姿を替えたとき・官職を選び直したときに描き直しながら、段の名前を引く */
export function useStageFace(): (stage: Stage) => StageFace {
  usePostChanges();
  return stageFace;
}
