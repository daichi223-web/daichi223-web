import { describe, it, expect, vi } from "vitest";
import { pickHomeCohort, readKyotoSeen, writeKyotoSeen } from "@/lib/ranking";
import { CAPS, DRAWN_STAGE_IDS, SITES, kamoAt, makeWorld, plotsFor } from "@/lib/miyako/world";
import { isOji } from "@/lib/miyako/ie";
import { HEIJOKYU, kyuRect } from "@/lib/miyako/heijokyu";
import { BASHO, miyakoOf } from "@/lib/miyako/dekigoto";
import { GUIDES } from "@/lib/miyako/guide";
import { DAIRI, DAIRI_R, INNER, WATARI, dairiAt, dairiProgress, rectOf } from "@/lib/miyako/dairi";
import { hourJst, jikoku, sunHours, sunrises, workDone } from "@/lib/jikoku";
import {
  KYOTO_STAGES,
  KYOTO_EACH_THRESHOLDS,
  kyotoBefore,
  kyotoCapital,
  entryYearOf,
  gradeOfEntryYear,
  kyotoLine,
  kyotoNow,
  kyotoProgress,
  kyotoView,
  peopleNeeded,
  totalNeeded,
  type KyotoTally,
} from "@/lib/kyoto";

const tally = (members: number, total: number, atLeast: Record<number, number>): KyotoTally => ({ members, total, atLeast });

describe("京都の段階の表", () => {
  it("段階は前ほど軽く、後ろほど重い（1人平均と1人の問題数）", () => {
    for (let i = 1; i < KYOTO_STAGES.length; i++) {
      expect(KYOTO_STAGES[i].avg).toBeGreaterThan(KYOTO_STAGES[i - 1].avg);
      expect(KYOTO_STAGES[i].each).toBeGreaterThanOrEqual(KYOTO_STAGES[i - 1].each);
      expect(KYOTO_STAGES[i].share).toBeGreaterThan(0);
      expect(KYOTO_STAGES[i].share).toBeLessThanOrEqual(1);
    }
    expect(new Set(KYOTO_STAGES.map((s) => s.id)).size).toBe(KYOTO_STAGES.length);
  });
  it("サーバーが人数を返す線は each を重複なく小さい順に", () => {
    expect(KYOTO_EACH_THRESHOLDS).toEqual([...new Set(KYOTO_STAGES.map((s) => s.each))].sort((a, b) => a - b));
  });
  it("人数と合計は登録者数の割合", () => {
    const suzaku = KYOTO_STAGES.find((s) => s.id === "heijo-suzaku")!;
    expect(peopleNeeded(suzaku, 331)).toBe(166); // 331 × 0.5 の切り上げ
    expect(peopleNeeded(suzaku, 29)).toBe(15);
    expect(peopleNeeded(suzaku, 1)).toBe(1);
    expect(totalNeeded(suzaku, 331)).toBe(331 * 25);
    expect(totalNeeded(suzaku, 0)).toBe(25);
  });
});

describe("京都の今", () => {
  it("2026-12-15 の本番の1年：東大寺の大仏まで（10）が建って唐招提寺を造っている。足した内裏・朝堂院・第二次大極殿はもう建っている", () => {
    // 登録331人・累計79,821問・100問以上178人・150問以上140人（本番の集計）。20・80問以上は読んでいないので間の仮の値
    const t = tally(331, 79821, { 5: 278, 10: 268, 20: 255, 30: 243, 50: 215, 80: 190, 100: 178, 150: 140, 200: 119, 250: 96 });
    const v = kyotoView(t);
    expect(v.built).toBe(10);
    expect(v.current?.id).toBe("toshodaiji");
    expect(kyotoCapital(v)).toBe("平城京");
    expect(v.lackTotal).toBe(331 * 260 - 79821);
    expect(v.lackPeople).toBe(166 - 140);
    expect(kyotoLine(v)).toEqual({ head: "唐招提寺を造っている", lack: ["みんなで あと 6,239問 正解", "150問以上 正解した人が あと 26人"] });
  });
  it("平城京が全部できたら平安遷都に入る（都が平安京に変わる）", () => {
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 0;
    for (const k of [5, 10, 20, 30, 50, 80, 100, 150, 200]) all[k] = 100;
    const v = kyotoView(tally(100, 100 * 450, all));
    expect(v.built).toBe(13);
    expect(v.last?.id).toBe("heijo-toin");
    expect(v.current?.id).toBe("heian-sento");
    expect(kyotoCapital(v)).toBe("平安京");
    expect(kyotoLine(v).head).toBe("平安京への遷都を進めている");
  });
  it("段階は平城京が先で、そのあと平安京だけ", () => {
    const caps = KYOTO_STAGES.map((s) => s.capital);
    const firstHeian = caps.indexOf("平安京");
    expect(caps.slice(0, firstHeian).every((c) => c === "平城京")).toBe(true);
    expect(caps.slice(firstHeian).every((c) => c === "平安京")).toBe(true);
    expect(KYOTO_STAGES[0].id).toBe("heijo-sento");
    expect(KYOTO_STAGES[firstHeian].id).toBe("heian-sento");
  });
  it("問題数がそろっても人数が足りなければ建たない（人数だけ残る）", () => {
    const v = kyotoView(tally(10, 1000, { 5: 2, 10: 2 }));
    expect(v.built).toBe(0);
    expect(v.lackTotal).toBe(0);
    expect(v.lackPeople).toBe(1);
    expect(kyotoLine(v).lack).toEqual(["5問以上 正解した人が あと 1人"]);
  });
  it("前の段階ができるまで後ろは建たない", () => {
    // 人数が5問の線だけ足りず、ほかは十分
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 100;
    all[5] = 0;
    expect(kyotoView(tally(100, 10_000_000, all)).built).toBe(0);
  });
  it("全部建ったら current は null、一言は最後の段階", () => {
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 100;
    const v = kyotoView(tally(100, 100 * 5000, all));
    expect(v.built).toBe(KYOTO_STAGES.length);
    expect(v.current).toBeNull();
    expect(kyotoLine(v)).toEqual({ head: KYOTO_STAGES[KYOTO_STAGES.length - 1].done, lack: [] });
  });
});

describe("平安京の量（2026-12-15 ユーザー「平安京ができあがる基準が低いと思う」）", () => {
  it("花の都は1人平均5,000問・登録者の半分が2,000問。唐招提寺までの量は変えない", () => {
    expect(KYOTO_STAGES[31]).toMatchObject({ id: "hana", avg: 5000, share: 0.5, each: 2000 });
    expect(KYOTO_STAGES[10]).toMatchObject({ id: "toshodaiji", avg: 260, share: 0.5, each: 150 });
  });
});

describe("教材に出る寺社・邸宅の段階（2026-12-18）", () => {
  const ids = KYOTO_STAGES.map((s) => s.id);
  it("貴族の邸宅のあとに東三条殿・仁和寺・北野天満宮、賀茂祭のあとに土御門殿・法成寺、そのあと平等院", () => {
    expect(ids.slice(ids.indexOf("shinden"), ids.indexOf("byodoin") + 1)).toEqual([
      "shinden", "higashisanjo", "ninnaji", "kitano", "aoi", "tsuchimikado", "hojoji", "byodoin",
    ]);
    expect(KYOTO_STAGES.length).toBe(32);
  });
  it("年の分かるものは年の順（仁和寺 888・北野天満宮 947・法成寺 1022・平等院鳳凰堂 1053・法勝寺の塔 1083・蓮華王院 1164）", () => {
    const year: [string, number][] = [["ninnaji", 888], ["kitano", 947], ["hojoji", 1022], ["byodoin", 1053], ["hosshoji", 1083], ["sanjusangendo", 1164]];
    for (let i = 1; i < year.length; i++) {
      expect(year[i][1]).toBeGreaterThan(year[i - 1][1]);
      expect(ids.indexOf(year[i][0]), year[i][0]).toBeGreaterThan(ids.indexOf(year[i - 1][0]));
    }
  });
  it("今までの段階の量は変えていない。足した段階の each は今ある値だけ", () => {
    const want: [string, number, number][] = [
      ["dairi", 2250, 950], ["shinden", 2600, 1100], ["aoi", 3000, 1250], ["byodoin", 3500, 1400], ["hosshoji", 4000, 1600], ["sanjusangendo", 4500, 1800],
    ];
    for (const [id, avg, each] of want) expect(KYOTO_STAGES.find((s) => s.id === id), id).toMatchObject({ avg, each });
    for (const id of ["higashisanjo", "ninnaji", "kitano", "tsuchimikado", "hojoji"]) {
      const s = KYOTO_STAGES.find((x) => x.id === id)!;
      expect([1100, 1250, 1400], id).toContain(s.each);
      expect(s.capital).toBe("平安京");
    }
  });
  it("造営の年が未照合の東三条殿・土御門殿は、完成の一言に年を書かない", () => {
    for (const id of ["higashisanjo", "tsuchimikado"]) expect(KYOTO_STAGES.find((s) => s.id === id)!.done, id).not.toMatch(/[0-9０-９]/);
  });
});

describe("名所の説明", () => {
  it("地図の名所・朱雀大路・都そのものに説明があり、余りは無い", () => {
    const want = new Set([
      ...SITES.map((s) => `${s.cap} ${s.name}`),
      ...DAIRI.map((b) => `平安京 ${b.name}`),
      "平城京 朱雀大路", "平安京 朱雀大路", ...BASHO.flatMap((b) => (b.name ? [`${miyakoOf(b)} ${b.name}`] : [])), "平城京 平城京", "平安京 平安京",
    ]);
    expect(Object.keys(GUIDES).sort()).toEqual([...want].sort());
  });
  it("読みはひらがな、説明は130字まで", () => {
    for (const [k, g] of Object.entries(GUIDES)) {
      expect(g.yomi, k).toMatch(/^[ぁ-んー]+$/);
      expect([...g.text].length, k).toBeLessThanOrEqual(130);
      expect([...(g.now ?? "")].length, k).toBeLessThanOrEqual(45);
    }
  });
});

describe("内裏の建物（京都市の発掘調査速報 No.45 の平面図を測った位置）", () => {
  const c = (name: string) => {
    const [l, t, r, b] = rectOf(DAIRI.find((x) => x.name === name)!.px);
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, d: b - t };
  };
  it("並び：真ん中の線に紫宸殿から北へ、西に清涼殿・藤壺、東に温明殿・桐壺", () => {
    const mid = ["承明門", "紫宸殿", "仁寿殿", "承香殿", "常寧殿", "貞観殿", "玄輝門"].map(c);
    for (let i = 1; i < mid.length; i++) {
      expect(mid[i].y).toBeLessThan(mid[i - 1].y);
      expect(Math.abs(mid[i].x - mid[0].x)).toBeLessThan(0.02);
    }
    for (const [w, e] of [["後涼殿", "清涼殿"], ["清涼殿", "仁寿殿"], ["仁寿殿", "綾綺殿"], ["綾綺殿", "温明殿"], ["校書殿", "紫宸殿"], ["紫宸殿", "宜陽殿"], ["弘徽殿", "常寧殿"], ["常寧殿", "麗景殿"], ["飛香舎", "弘徽殿"], ["麗景殿", "昭陽舎"]])
      expect(c(w).x, `${w}→${e}`).toBeLessThan(c(e).x);
    for (const [n, s] of [["襲芳舎", "凝華舎"], ["凝華舎", "飛香舎"], ["飛香舎", "後涼殿"], ["登華殿", "弘徽殿"], ["弘徽殿", "清涼殿"], ["宣耀殿", "麗景殿"], ["淑景北舎", "淑景舎"], ["淑景舎", "昭陽北舎"], ["昭陽北舎", "昭陽舎"], ["昭陽舎", "温明殿"], ["校書殿", "安福殿"], ["宜陽殿", "春興殿"]])
      expect(c(n).y, `${n}→${s}`).toBeLessThan(c(s).y);
    // 棟の向き
    for (const n of ["清涼殿", "後涼殿", "校書殿", "宜陽殿", "綾綺殿", "温明殿", "弘徽殿", "麗景殿"]) expect(c(n).d, n).toBeGreaterThan(c(n).w);
    for (const n of ["紫宸殿", "仁寿殿", "承香殿", "常寧殿", "貞観殿", "飛香舎", "昭陽舎"]) expect(c(n).w, n).toBeGreaterThan(c(n).d);
  });
  it("重ならず、門のほかは内郭の中、外郭の門は築地の上。中を押すとその建物", () => {
    DAIRI.forEach((b, i) => {
      const [l, t, r, d] = rectOf(b.px);
      for (const o of DAIRI.slice(i + 1)) {
        const q = rectOf(o.px);
        expect(l < q[2] && q[0] < r && t < q[3] && q[1] < d, `${b.name}と${o.name}`).toBe(false);
      }
      if (!b.kind) expect(l > INNER[0] && r < INNER[2] && t > INNER[1] && d < INNER[3], b.name).toBe(true);
      expect(dairiAt((l + r) / 2, (t + d) / 2)).toBe(b.name);
    });
    expect((DAIRI_R[2] - DAIRI_R[0]) / (DAIRI_R[3] - DAIRI_R[1])).toBeCloseTo(228 / 308, 2);
    for (const [, p, q] of WATARI) for (const n of [p, q]) expect(DAIRI.some((b) => b.name === n), n).toBe(true);
  });
  it("材木と大工が集まるにつれて1棟ずつ建つ", () => {
    expect(dairiProgress(0)).toEqual({ done: 0, now: 0 });
    expect(dairiProgress(2.5 / DAIRI.length).done).toBe(2);
    expect(dairiProgress(2.5 / DAIRI.length).now).toBeCloseTo(0.5);
    expect(dairiProgress(1)).toEqual({ done: DAIRI.length, now: 0 });
  });
});

describe("平城宮の中（奈文研 平城第503次調査の資料 図1を測った位置）", () => {
  const site = (name: string) => SITES.filter((s) => s.cap === "平城京" && s.name === name).map((s) => s.r);
  const cx = (r: readonly number[]) => (r[0] + r[2]) / 2;
  it("並び：朱雀門の北に中央の朝堂院と大極殿、東に南から 朝堂院・第二次大極殿・内裏", () => {
    const [higashi, chuo] = site("朝堂院");
    const [d1, d2, dairi, toin] = ["大極殿", "第二次大極殿", "内裏", "東院"].map((n) => site(n)[0]);
    expect(cx(chuo)).toBeCloseTo(16, 1);
    expect(chuo[1]).toBeGreaterThan(d1[3]);
    for (const r of [higashi, d2, dairi]) expect(Math.abs(cx(r) - 18.06)).toBeLessThan(0.05);
    expect(dairi[3]).toBeLessThan(d2[1]);
    expect(d2[3]).toBeLessThan(higashi[1]);
    expect(Math.abs((dairi[2] - dairi[0]) * 133 - 180)).toBeLessThan(10); // 約180m
    expect(toin[0]).toBeGreaterThan(20);
    expect(toin[2]).toBeLessThanOrEqual(22);
    expect(site("兵部省")[0][2]).toBeLessThan(site("式部省")[0][0]);
  });
  it("建物は敷地の中にあり、重ならない。朝堂は中央4・東12（と朝集殿2）", () => {
    for (const k of HEIJOKYU) {
      k.halls.forEach((q, i) => {
        expect(q[0] >= k.px[0] && q[1] >= k.px[1] && q[2] <= k.px[2] && q[3] <= k.px[3], `${k.name} ${i}`).toBe(true);
        for (const o of k.halls.slice(i + 1)) expect(q[0] < o[2] && o[0] < q[2] && q[1] < o[3] && o[1] < q[3], `${k.name} ${i}`).toBe(false);
      });
      const s = kyuRect(k.px);
      expect(s[0] >= 12 && s[2] <= 22 && s[1] >= 0 && s[3] <= 8, k.name).toBe(true);
    }
    expect(HEIJOKYU.filter((k) => k.name === "朝堂院").map((k) => k.halls.length)).toEqual([14, 4]);
  });
  it("都の最初と最後の段階の番号は、段階の表と同じ", () => {
    const n = KYOTO_STAGES.filter((s) => s.capital === "平城京").length;
    expect([CAPS["平城京"].first, CAPS["平城京"].last, CAPS["平安京"].first, CAPS["平安京"].last]).toEqual([1, n, n + 1, KYOTO_STAGES.length]);
  });
});

describe("都のあゆみ", () => {
  it("完成した段階の数ごとの都。始まる前は平城京、13段階まで平城京、14段階から平安京", () => {
    expect([0, 1, 13, 14, 32].map(kyotoBefore)).toEqual(["平城京", "平城京", "平城京", "平安京", "平安京"]);
  });
});

describe("入学年度", () => {
  const jst = (s: string) => Date.parse(`${s}T00:00:00+09:00`);
  it("4月はじまりの年度 − 学年 + 1", () => {
    expect(entryYearOf(1, jst("2026-12-15"))).toBe(2026);
    expect(entryYearOf(2, jst("2027-04-01"))).toBe(2026);
    expect(entryYearOf(1, jst("2027-03-31"))).toBe(2026);
    expect(entryYearOf(3, jst("2029-03-31"))).toBe(2026);
    expect(entryYearOf(1, jst("2027-04-01"))).toBe(2027);
  });
});

describe("代の今の学年", () => {
  const jst = (s: string) => Date.parse(`${s}T00:00:00+09:00`);
  it("入学年度から今の学年（entryYearOf の逆）", () => {
    expect(gradeOfEntryYear(2026, jst("2026-12-15"))).toBe(1);
    expect(gradeOfEntryYear(2025, jst("2026-12-15"))).toBe(2);
    expect(gradeOfEntryYear(2026, jst("2027-04-01"))).toBe(2);
    for (const g of [1, 2, 3]) expect(gradeOfEntryYear(entryYearOf(g, jst("2027-01-10")), jst("2027-01-10"))).toBe(g);
  });
});

describe("先生がホームで見る代", () => {
  const c = (entryYear: number, grade: number) => ({ entryYear, grade, kyoto: { members: 1, total: 0, atLeast: {} } });
  const list = [c(2026, 1), c(2025, 2), c(2024, 3)];
  it("選んだ代 → 先生の登録の学年 → いちばん下の学年", () => {
    expect(pickHomeCohort(list, 2024, 1)?.grade).toBe(3);
    expect(pickHomeCohort(list, null, 2)?.grade).toBe(2);
    expect(pickHomeCohort(list, 2019, null)?.grade).toBe(1);
    expect(pickHomeCohort([], null, 1)).toBeNull();
  });
});

describe("都の地図の進み", () => {
  it("材木は前の段階の分を引いて数え、大工は each 問に届いた人の割合", () => {
    // 平城遷都〜東大寺の大仏が完成し、唐招提寺を造っている
    const t = tally(100, 18000 + 4000, { 5: 100, 10: 100, 20: 100, 30: 100, 50: 100, 80: 100, 100: 60, 150: 25 });
    const v = kyotoView(t);
    expect(v.current?.id).toBe("toshodaiji");
    expect(kyotoProgress(v, t)).toEqual({ wood: 0.5, men: 0.5 }); // 18,000 → 26,000 の半分、50人のうち25人
  });
  it("条件の片方だけ足りたときは 1 で止まる。全部できたら 1", () => {
    const t = tally(100, 900000, { 5: 10 });
    expect(kyotoProgress(kyotoView(t), t)).toEqual({ wood: 1, men: 10 / 30 });
    const all = tally(1, 99999, Object.fromEntries(KYOTO_EACH_THRESHOLDS.map((k) => [k, 1])));
    expect(kyotoProgress(kyotoView(all), all)).toEqual({ wood: 1, men: 1 });
  });
  it("どの段階も地図に描く所がある", () => {
    expect(KYOTO_STAGES.filter((s) => !DRAWN_STAGE_IDS.has(s.id)).map((s) => s.id)).toEqual([]);
  });
  it("名所は、実測の緯度経度から出した町の座標の所にある", () => {
    // E:/A2A/_work/kobun-kyoto/layout/geo/conv.py の値（x 西→東、y 北→南。1＝1町）
    const at: [string, number, number][] = [
      ["平城京 大極殿", 16.03, 2.22], ["平城京 唐招提寺", 9.41, 17.3], ["平城京 興福寺", 41.35, 11.27], ["平城京 東大寺", 47.37, 6.59],
      ["平安京 東寺", 19.32, 35.17], ["平安京 西寺", 12.95, 34.86], ["平安京 神泉苑", 19.66, 10.01], ["平安京 高陽院", 23.56, 5.27],
      ["平安京 東三条殿", 24.72, 9.49], ["平安京 法勝寺（白河）", 45.57, 8.32], ["平安京 蓮華王院", 35.04, 28.93],
      // 2026-12-18（E:/A2A/_work/kobun-machi/jisha-research.md）。仁和寺・北野天満宮は境内の代表点、土御門殿・法成寺は条坊の範囲の中央
      ["平安京 仁和寺", -3.0, -5.7], ["平安京 北野天満宮", 11.0, -4.1], ["平安京 土御門殿", 31.5, 1.0], ["平安京 法成寺", 33.0, 1.0],
    ];
    for (const [name, x, y] of at) {
      const s = SITES.find((v) => `${v.cap} ${v.name}` === name);
      expect(s, name).toBeDefined();
      const [a, b, c, d] = s!.r;
      expect(x >= a && x <= c && y >= b && y <= d, name).toBe(true);
    }
  });
  it("葬送の地：鳥辺野と蓮台野は今の場所から出した所、化野は方角だけ合わせて都の西の外にある", () => {
    const r = (n: string) => BASHO.find((b) => b.name === n)!.r;
    const has = (q: readonly number[], x: number, y: number) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];
    expect(has(r("鳥辺野"), 38.9, 24.7), "大谷本廟").toBe(true);
    expect(r("鳥辺野")[2], "清水寺（43.6）より西").toBeLessThan(43.6);
    expect(has(r("蓮台野"), 13.5, -10.8), "上品蓮台寺").toBe(true);
    // 化野念仏寺（−34.9, −1.6）は大極殿（16, 4 のあたり）から見てほぼ真西
    const [a, b, c, d] = r("化野");
    expect(c).toBeLessThan(0);
    expect(Math.abs(Math.atan2((b + d) / 2 - 4, 16 - (a + c) / 2) - Math.atan2(-1.6 - 4, 16 + 34.9))).toBeLessThan(0.1);
  });
  it("牛車は大路だけを通る。自分の大きな家（2×2町）の中は、人も牛車も通らない", () => {
    // 絵は描かない（テストの環境に canvas が無いので、何もしない物を渡す）
    const g: unknown = new Proxy(() => g, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : g), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }) });
    for (const [capital, built] of [["平城京", 13], ["平安京", 32]] as const) {
      const st = { capital, built, wood: 0, men: 0, stock: 0 };
      const walks = (w: ReturnType<typeof makeWorld>) => w.items.flatMap((i) => (i.walk && !i.walk.once ? [{ ox: i.ox, ...i.walk }] : []));
      const ox = walks(makeWorld(st)).filter((w) => w.ox);
      expect(ox.length, capital).toBeGreaterThan(2);
      for (const { a, b } of ox) expect(isOji(a[0] === b[0] ? a[0] : a[1]), `${capital} ${a}→${b}`).toBe(true);
      const lot = plotsFor(capital, 21, true)[0];
      const home = { x: lot.x, y: lot.y, tier: 5, big: true } as NonNullable<Parameters<typeof makeWorld>[0]["home"]>;
      for (const { a, b } of walks(makeWorld({ ...st, home }))) {
        const inside = Array.from({ length: 41 }, (_, k) => k / 40).some((k) => {
          const x = a[0] + (b[0] - a[0]) * k,
            y = a[1] + (b[1] - a[1]) * k;
          return x > lot.x + 0.1 && x < lot.x + 1.9 && y > lot.y + 0.1 && y < lot.y + 1.9;
        });
        expect(inside, `${capital} ${a}→${b}`).toBe(false);
      }
    }
    vi.unstubAllGlobals();
  });
  it("土御門殿は東京極大路の西の京内、法成寺はその東の京外で、碑（32.7, 2.1）は法成寺の南西の角のそば", () => {
    const r = (n: string) => SITES.find((s) => s.cap === "平安京" && s.name === n)!.r;
    const [t, h] = [r("土御門殿"), r("法成寺")];
    expect(t[0] >= 31 && t[2] <= 32 && t[1] >= 0 && t[3] <= 2).toBe(true);
    expect(h[0] >= 32 && h[2] <= 34.3 && h[1] >= 0 && h[3] <= 2).toBe(true);
    expect(Math.hypot(h[0] - 32.7, h[3] - 2.1)).toBeLessThan(0.6);
    expect(r("東三条殿")).toEqual(SITES.find((s) => s.id === "higashisanjo")!.r);
  });
  it("名所どうしは重ならず、鴨川に掛からない", () => {
    for (const cap of ["平城京", "平安京"] as const) {
      const list = SITES.filter((s) => s.cap === cap && !s.open && !s.fest);
      list.forEach((s, i) => {
        for (const o of list.slice(i + 1))
          expect(s.r[0] < o.r[2] && o.r[0] < s.r[2] && s.r[1] < o.r[3] && o.r[1] < s.r[3], `${s.name}と${o.name}`).toBe(false);
        for (let y = s.r[1]; y <= s.r[3]; y += 0.5) {
          const k = kamoAt(CAPS[cap], y);
          expect(k + 0.7 < s.r[0] || k - 0.7 > s.r[2], `${s.name}と鴨川`).toBe(true);
        }
      });
    }
  });
});

describe("当時の時刻", () => {
  const jst = (s: string) => Date.parse(`${s}:00+09:00`);
  it("子の刻は23時から。1刻は30分、1分は3分", () => {
    expect([0, 1, 5, 12, 17, 22.9, 23.5].map((h) => jikoku(h).name)).toEqual(["子の刻", "丑の刻", "卯の刻", "午の刻", "酉の刻", "亥の刻", "子の刻"]);
    expect([23, 0, 6, 7.1, 21.75].map((h) => jikoku(h).full)).toEqual(["子一刻", "子三刻", "卯三刻", "辰一刻二分", "亥二刻五分"]);
  });
  it("日の出・日の入りは延喜式の表。春分の日ごろは卯三刻と酉三刻", () => {
    const of = (d: string) => { const s = sunHours(jst(`${d}T12:00`)); return [jikoku(s.rise).full, jikoku(s.set).full]; };
    expect(of("2026-12-15")).toEqual(["辰一刻一分", "申四刻七分"]); // 大雪の1〜12日
    expect(of("2026-12-25")).toEqual(["辰一刻二分", "申四刻六分"]); // 大雪13日〜冬至15日
    expect(of("2027-03-25")).toEqual(["卯三刻", "酉三刻"]);
    expect(of("2027-06-25")).toEqual(["寅四刻六分", "戌一刻二分"]);
  });
  it("一年のどの日も、日の出は4時半〜7時半・日の入りは16時半〜19時半で、隣の日と12分より離れない（原文でいちばん大きい段差が12分）", () => {
    let before = sunHours(jst("2026-01-01T12:00"));
    for (let i = 1; i <= 366; i++) {
      const s = sunHours(jst("2026-01-01T12:00") + i * 86400e3);
      expect(s.rise).toBeGreaterThan(4.5); expect(s.rise).toBeLessThan(7.5);
      expect(s.set).toBeGreaterThan(16.5); expect(s.set).toBeLessThan(19.5);
      expect(Math.abs(s.rise - before.rise)).toBeLessThan(12 / 60 + 1e-9);
      expect(Math.abs(s.set - before.set)).toBeLessThan(12 / 60 + 1e-9);
      before = s;
    }
  });
  it("日の出から日の入りまでが仕事。夜は前の日の仕事が終わった姿", () => {
    const { last, prev, next } = sunrises(jst("2026-12-15T03:00"));
    expect([prev, last, next].map((m) => new Date(m + 9 * 3600e3).toISOString().slice(5, 16))).toEqual(["12-13T07:03", "12-14T07:03", "12-15T07:03"]);
    expect(workDone(jst("2026-12-15T03:00"))).toBe(1);
    expect(workDone(jst("2026-12-15T07:03"))).toBe(0);
    expect(workDone(jst("2026-12-15T11:57"))).toBeCloseTo(0.5, 2);
    expect(workDone(jst("2026-12-15T16:51"))).toBe(1);
    expect(hourJst(jst("2026-12-15T16:51"))).toBeCloseTo(16.85, 5);
  });
});

describe("今の時刻の都（材木の使い方）", () => {
  const jst = (s: string) => Date.parse(`2026-12-${s}:00+09:00`);
  const from = sunrises(jst("15T12:00")).last; // 15日 7:03
  const at: Record<number, number> = Object.fromEntries(KYOTO_EACH_THRESHOLDS.map((k) => [k, 100]));
  // 登録100人・累計 22,000（唐招提寺 18,000〜26,000 の途中）。前の一日に 1,000、今日の日の出のあとに 300
  const t: KyotoTally = { ...tally(100, 22000, at), wood: { from, yesterday: 1000, since: 300 } };
  it("前の一日の分を日の出から日の入りまでに使い、今日の分は次の日の出まで積んでおく", () => {
    expect(kyotoNow(t, jst("15T07:03"))).toMatchObject({ today: 1000, left: 1000, next: 300, used: { total: 20700 } });
    expect(kyotoNow(t, jst("15T11:58"))).toMatchObject({ left: 500, next: 300, used: { total: 21200 } });
    expect(kyotoNow(t, jst("15T20:00"))).toMatchObject({ left: 0, next: 300, used: { total: 21700 } });
    expect(kyotoNow(t, jst("16T03:00"))).toMatchObject({ left: 0, next: 300 });
  });
  it("控えが日の出をまたいでも続きになる。2日たった控えは使い終えた姿", () => {
    expect(kyotoNow(t, jst("16T07:04"))).toMatchObject({ today: 300, left: 300, next: 0 });
    expect(kyotoNow(t, jst("17T12:00"))).toMatchObject({ today: 0, left: 0, next: 0, used: { total: 22000 } });
    expect(kyotoNow({ ...t, wood: undefined }, jst("15T12:00"))).toMatchObject({ left: 0, next: 0, used: { total: 22000 } });
  });
  it("残りの本数は、積んである分も集まった分に入れる。足りていれば使い終えたときに完成する", () => {
    expect(kyotoNow(t, jst("15T07:03")).view.lackTotal).toBe(4000);
    const full = { ...t, total: 26200 };
    const noon = kyotoNow(full, jst("15T11:58"));
    expect(noon.view.current?.id).toBe("toshodaiji");
    expect(kyotoLine(noon.view).lack).toEqual(["正解数も人数もそろった"]);
    expect(kyotoNow({ ...full, total: 26300 }, jst("15T17:00")).view.last?.id).toBe("toshodaiji");
  });
});

describe("完成の知らせを見終えた段階", () => {
  it("代ごとに覚える。壊れた控えは無いものとする", () => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    expect(readKyotoSeen(2026)).toBeNull();
    writeKyotoSeen(2026, 7);
    writeKyotoSeen(2025, 0);
    expect([readKyotoSeen(2026), readKyotoSeen(2025)]).toEqual([7, 0]);
    // 段階を足す前の控え（段階の数）は、同じ段階まで見終えたものとして読む：7＝東大寺の大仏 → 今の10
    localStorage.setItem("kobun.kyoto.seen", '{"2026":7,"2025":0,"2024":22}');
    expect([2026, 2025, 2024].map(readKyotoSeen)).toEqual([10, 0, 32]);
    // 2026-12-18 に5段階を足したあとも、前の形（段階の数）と今の形（最後の段階の id）が同じ段階を指す
    // 17＝貴族の邸宅 → 22、18＝賀茂祭 → 26、19＝平等院 → 29
    localStorage.setItem("kobun.kyoto.seen", '{"2026":17,"2025":18,"2024":19}');
    expect([2026, 2025, 2024].map(readKyotoSeen)).toEqual([22, 26, 29]);
    localStorage.setItem("kobun.kyoto.seen", '{"2026":"shinden","2025":"aoi","2024":"byodoin","2023":"kitano","2022":"toshodaiji"}');
    expect([2026, 2025, 2024, 2023, 2022].map(readKyotoSeen)).toEqual([22, 26, 29, 25, 11]);
    writeKyotoSeen(2021, 28);
    expect(JSON.parse(localStorage.getItem("kobun.kyoto.seen")!)["2021"]).toBe("hojoji");
    localStorage.setItem("kobun.kyoto.seen", "{broken");
    expect(readKyotoSeen(2026)).toBeNull();
    vi.unstubAllGlobals();
  });
});
