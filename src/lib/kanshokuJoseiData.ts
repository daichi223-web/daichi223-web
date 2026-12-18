// 生成物。手で直さない。作り直し: node scripts/build-kanshoku-josei.mjs --write（正本 = E:\A2A\_work\kobun-josei-shusse\josei.json）
// 女性版（宮仕えの道）の21段の職・后妃・読み・解説・装束の名。使い方は kanshokuJosei.ts。
// 解説の文と時代区分の呼び名は AI 作成・教員未確認（各職の ai・teacherChecked）。読みは表示してよいものだけ入れてある（無い職は読みを出さない）。

export type JoseiMark = '律令' | '実例' | '慣例' | 'ゲームの都合';
export type JoseiPart = 'head' | 'robe' | 'train' | 'item' | 'belt';
export type JoseiPost = {
  kind: '女官' | '后妃'; tsukasa: string;
  kana?: string;
  /** 読みの典拠（論文で確かめた読みだけ。「くわしく」に出す） */
  kanaSource?: string;
  text: string; sources: readonly string[]; ai: boolean; teacherChecked: boolean;
};
export type JoseiOption = { name: string; junni?: string; marks: readonly JoseiMark[]; note?: string };
export type JoseiStage = {
  n: number; era: string; defaultPost: string;
  posts: readonly JoseiOption[]; kouhi: readonly JoseiOption[];
  examples: readonly { who: string; post: string | null; text: string }[];
  display: Record<JoseiPart, string>;
};

export const JOSEI_POSTS: Readonly<Record<string, JoseiPost>> = {
  "女孺": {"kind":"女官","tsukasa":"各司（散事）","kana":"にょじゅ","text":"後宮の下級の女官で、各司に配されて御殿の掃除や灯火の世話などの雑用をした。上の官に進む者もいた。","sources":["kb_nyoju","kb_nyoju2","kansei_kokyu"],"ai":true,"teacherChecked":false},
  "采女": {"kind":"女官","tsukasa":"水司・膳司（散事）","kana":"うねめ","text":"地方の郡司の一族から差し出された女性で、天皇の食事など身の回りの雑用に仕えた。平安中期には地位が下がったが、陪膳の采女などとして残った。","sources":["kb_uneme","kansei_kokyu"],"ai":true,"teacherChecked":false},
  "典書": {"kind":"女官","tsukasa":"書司","kana":"ふんのすけ","text":"書物や紙・墨・筆、琴や笛などの楽器を管理する書司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_fumi","kb_tensho","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典薬": {"kind":"女官","tsukasa":"薬司","kana":"くすりのすけ","text":"天皇の薬のことを受け持つ薬司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kusuri","kb_tenyaku","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典兵": {"kind":"女官","tsukasa":"兵司","kana":"つわもののすけ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"後宮に置いた武器を管理する兵司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_hyoushi","kansei_kokyu","kb_nyokan","okajima2022","piggott2013"],"ai":true,"teacherChecked":false},
  "典闈": {"kind":"女官","tsukasa":"闈司","kana":"てんい","text":"内裏の門の鍵とその出し入れを受け持つ闈司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_ishi","kb_ten_i","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典殿": {"kind":"女官","tsukasa":"殿司","kana":"とのものすけ","text":"輿や灯火、薪や炭など、御殿の暮らしの品を受け持つ殿司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_tonomori","kb_tenden","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典掃": {"kind":"女官","tsukasa":"掃司","kana":"かにもりのすけ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"敷物を敷き、掃除をして儀式の場を整える掃司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kamori","kansei_kokyu","kb_nyokan","okajima2022","piggott2014"],"ai":true,"teacherChecked":false},
  "典水": {"kind":"女官","tsukasa":"水司","kana":"もいとりのすけ","text":"天皇の飲み水や粥を差し上げる水司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_moitori","kb_moitori2","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典酒": {"kind":"女官","tsukasa":"酒司","kana":"さけのすけ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"天皇の飲む酒を造る酒司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_sake","kansei_kokyu","kb_nyokan","okajima2022","piggott2014","piggott2013"],"ai":true,"teacherChecked":false},
  "掌膳": {"kind":"女官","tsukasa":"膳司","kana":"かしわでのじょう","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"天皇の食事を整えて毒味をする膳司の判官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kashiwade","kansei_kokyu","kb_nyokan","okajima2022","piggott2014","piggott2013"],"ai":true,"teacherChecked":false},
  "掌縫": {"kind":"女官","tsukasa":"縫司","kana":"ぬいのじょう","text":"縫司の判官で、命婦がふだんの日に天皇に参るときや、元日などの朝礼のときに案内をした。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_nui2","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚掃": {"kind":"女官","tsukasa":"掃司","kana":"かにもりのかみ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"敷物を敷き、掃除や水まきをして儀式の場を整える掃司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kamori","kansei_kokyu","kb_nyokan","okajima2022","piggott2014","piggott2013"],"ai":true,"teacherChecked":false},
  "尚水": {"kind":"女官","tsukasa":"水司","kana":"もいとりのかみ","text":"天皇に飲み水や粥を差し上げる水司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_moitori","kb_moitori2","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "掌蔵": {"kind":"女官","tsukasa":"蔵司","kana":"くらのじょう","text":"蔵司の判官で、品物の出し入れと、絹織物や褒美の品を受け持った。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kuranojou","kb_kuranotsukasa","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚兵": {"kind":"女官","tsukasa":"兵司","kana":"つわもののかみ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"後宮に置いた武器を管理する兵司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_hyoushi","kansei_kokyu","kb_nyokan","okajima2022","piggott2013"],"ai":true,"teacherChecked":false},
  "尚闈": {"kind":"女官","tsukasa":"闈司","kana":"みかどのつかさのかみ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"内裏の門の鍵とその出し入れを受け持つ闈司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_ishi","kansei_kokyu","kb_nyokan","okajima2022","piggott2013"],"ai":true,"teacherChecked":false},
  "尚書": {"kind":"女官","tsukasa":"書司","kana":"ふみのかみ","text":"書物や文房具、楽器を受け持つ書司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_shousho","kb_fumi","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚薬": {"kind":"女官","tsukasa":"薬司","kana":"くすりのかみ","text":"薬司の長官で、天皇に薬を差し上げた。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_shouyaku","kb_kusuri","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚殿": {"kind":"女官","tsukasa":"殿司","kana":"とのもりのかみ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"輿や灯火、薪や炭など、御殿の暮らしの品を受け持つ殿司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_tonomori","kansei_kokyu","kb_nyokan","okajima2022","piggott2014","piggott2013"],"ai":true,"teacherChecked":false},
  "尚酒": {"kind":"女官","tsukasa":"酒司","kana":"さけのかみ","kanaSource":"論文（伊集院・義江・Piggott『専修史学』）","text":"天皇の飲む酒を造る酒司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_sake","kansei_kokyu","kb_nyokan","okajima2022","piggott2014","piggott2013"],"ai":true,"teacherChecked":false},
  "掌侍": {"kind":"女官","tsukasa":"内侍司","kana":"ないしのじょう","text":"内侍司の判官で、典侍の次の官。平安中期には、「内侍」と言えばおもにこの掌侍を指した。","sources":["kb_naishinojou","kb_naishi","kansei_kokyu"],"ai":true,"teacherChecked":false},
  "典膳": {"kind":"女官","tsukasa":"膳司","kana":"てんぜん","text":"天皇の食事を整えて毒味をする膳司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_tenzen","kb_kashiwade","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典縫": {"kind":"女官","tsukasa":"縫司","kana":"ぬいのすけ","text":"天皇の衣服を縫い、組紐を編む縫司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_nui","kb_nui2","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "典侍": {"kind":"女官","tsukasa":"内侍司","kana":"ないしのすけ","text":"内侍司の次官で、尚侍が后妃になることが多くなると、実際の長官の立場になった。平安中期からは、天皇の乳母が就く例が多かった。","sources":["kb_tenji","kb_naishinotsukasa","kb_menoto"],"ai":true,"teacherChecked":false},
  "典蔵": {"kind":"女官","tsukasa":"蔵司","kana":"くらのすけ","text":"神璽や天皇の衣服、宝物などを預かる蔵司の次官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kuranosuke","kb_kuranotsukasa","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚膳": {"kind":"女官","tsukasa":"膳司","kana":"かしわでのかみ","text":"天皇の食事と毒味、料理全般を受け持つ膳司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kashiwade","kansei_kokyu","kb_nyokan","okajima2022","kb_shouzen","piggott2014"],"ai":true,"teacherChecked":false},
  "尚縫": {"kind":"女官","tsukasa":"縫司","kana":"ぬいのかみ","text":"裁縫や組紐と、女官の仕事の出来・朝礼のことを受け持つ縫司の長官。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_nui2","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "尚侍": {"kind":"女官","tsukasa":"内侍司","kana":"ないしのかみ","text":"内侍司の長官で、天皇への取り次ぎと命令の伝達を受け持った。のちには女御・更衣に準じる席になり、摂関家の娘が東宮妃や后になる前に就いた。","sources":["kb_shoji","kb_naishinotsukasa","kansei_kokyu"],"ai":true,"teacherChecked":false},
  "尚蔵": {"kind":"女官","tsukasa":"蔵司","kana":"くらのかみ","text":"神璽や関所の割符、天皇の衣服、宝物を預かる蔵司の長官で、令では十二司でいちばん格が高かった。内侍司のほかの司は、10世紀半ばまでに任官の記録が消える。","sources":["kb_kuranokami","kb_kuranotsukasa","kansei_kokyu","kb_nyokan","okajima2022"],"ai":true,"teacherChecked":false},
  "更衣": {"kind":"后妃","tsukasa":"後宮（令に無い）","kana":"こうい","text":"天皇の妻のうち女御の下の位で、納言以下の家の娘がなるのがふつうだった。皇子女を生むと御息所と呼ばれ、女御に進む例もあった。","sources":["kb_koui"],"ai":true,"teacherChecked":false},
  "女御": {"kind":"后妃","tsukasa":"後宮（令に無い）","kana":"にょうご","text":"皇后・中宮の下、更衣の上の天皇の妻で、おもに摂関・大臣の娘がなった。平安中期には、女御から皇后に進むのが慣例になった。","sources":["kb_nyougo"],"ai":true,"teacherChecked":false},
  "中宮": {"kind":"后妃","tsukasa":"後宮","kana":"ちゅうぐう","text":"もとは皇后の住まいの呼び名で、のちに皇后の別の呼び名になった。一条天皇のとき后が2人立ち、中宮職が付いた彰子を中宮、定子を皇后と呼び分けた。","sources":["kb_chuugu","kb_kougou","kb_teishi"],"ai":true,"teacherChecked":false},
  "女蔵人": {"kind":"女官","tsukasa":"令に無い","kana":"にょくろうど","text":"令に定めの無い女官で、10世紀ごろから現れ、内侍や命婦の下で殿上の雑用をした。后や東宮にも置かれた。","sources":["kb_nyokurodo"],"ai":true,"teacherChecked":false},
  "命婦": {"kind":"女官","tsukasa":"令の身分の呼び名","kana":"みょうぶ","text":"令では、五位以上の位を持つ女性を内命婦、五位以上の官人の妻を外命婦と呼んだ。平安中期からは、掌侍の次に位置する四位・五位ほどの女房の呼び名になった。","sources":["kb_myobu","kb_uchimyobu","kansei_kokyu"],"ai":true,"teacherChecked":false},
};

export const JOSEI_STAGES: readonly JoseiStage[] = [
  {"n":1,"era":"宮人","defaultPost":"女孺","posts":[{"name":"女孺","junni":"散事（無位）","marks":["律令"]}],"kouhi":[],"examples":[],"display":{"head":"結い髪","robe":"唐衣なし","train":"無地の裳","item":"扇なし","belt":"単・衵"}},
  {"n":2,"era":"宮人","defaultPost":"典書","posts":[{"name":"典書","junni":"従八位","marks":["律令"]},{"name":"典薬","junni":"従八位","marks":["律令"]},{"name":"典兵","junni":"従八位","marks":["律令"]},{"name":"典闈","junni":"従八位","marks":["律令"]},{"name":"典殿","junni":"従八位","marks":["律令"]},{"name":"典掃","junni":"従八位","marks":["律令"]},{"name":"典水","junni":"従八位","marks":["律令"]},{"name":"典酒","junni":"従八位","marks":["律令"]},{"name":"掌膳","junni":"正八位","marks":["律令"],"note":"采女の出身の人が掌膳に就いた例がある。"},{"name":"掌縫","junni":"正八位","marks":["律令"]},{"name":"采女","junni":"散事（少初位）","marks":["律令","ゲームの都合"]}],"kouhi":[],"examples":[],"display":{"head":"垂髪","robe":"纐纈の唐衣","train":"纐纈の裳","item":"扇なし","belt":"単・衵"}},
  {"n":3,"era":"宮人","defaultPost":"掌蔵","posts":[{"name":"尚掃","junni":"従七位","marks":["律令"]},{"name":"尚水","junni":"従七位","marks":["律令"]},{"name":"掌蔵","junni":"従七位","marks":["律令"]},{"name":"尚兵","junni":"正七位","marks":["律令"]},{"name":"尚闈","junni":"正七位","marks":["律令"]}],"kouhi":[],"examples":[{"who":"伊福吉部徳足比売","post":"采女","text":"因幡から出仕した采女で、慶雲4年（707）に従七位下になった（骨蔵器の銘文）。8世紀初めの例。"}],"display":{"head":"垂髪","robe":"平絹の唐衣","train":"纐纈の裳","item":"蝙蝠","belt":"単・衵"}},
  {"n":4,"era":"宮人","defaultPost":"尚書","posts":[{"name":"尚書","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"尚薬","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"尚殿","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"女蔵人","marks":["慣例","ゲームの都合"],"note":"位は六位ほどと考えられている。"}],"kouhi":[],"examples":[],"display":{"head":"髪上げ（白い元結）","robe":"平絹の唐衣","train":"裾濃の裳","item":"蝙蝠","belt":"袿重ね"}},
  {"n":5,"era":"宮人","defaultPost":"尚書","posts":[{"name":"尚書","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"尚薬","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"尚殿","junni":"従六位","marks":["律令","ゲームの都合"]},{"name":"女蔵人","marks":["慣例","ゲームの都合"],"note":"位は六位ほどと考えられている。"}],"kouhi":[],"examples":[],"display":{"head":"髪上げ（白い元結）","robe":"平絹の唐衣","train":"裾濃の裳","item":"蝙蝠","belt":"袿重ね"}},
  {"n":6,"era":"宮人","defaultPost":"女蔵人","posts":[{"name":"女蔵人","marks":["慣例","ゲームの都合"],"note":"位は六位ほどと考えられている。"},{"name":"尚酒","junni":"正六位","marks":["律令","ゲームの都合"]}],"kouhi":[],"examples":[],"display":{"head":"髪上げ（白い元結）","robe":"平絹の唐衣","train":"裾濃の裳","item":"檜扇","belt":"袿重ね"}},
  {"n":7,"era":"宮人","defaultPost":"女蔵人","posts":[{"name":"女蔵人","marks":["慣例","ゲームの都合"],"note":"位は六位ほどと考えられている。"},{"name":"尚酒","junni":"正六位","marks":["律令","ゲームの都合"]}],"kouhi":[],"examples":[],"display":{"head":"髪上げ（釵子）","robe":"平絹の唐衣","train":"裾濃の裳","item":"檜扇","belt":"袿重ね"}},
  {"n":8,"era":"内命婦","defaultPost":"掌侍","posts":[{"name":"掌侍","junni":"従五位（807年から）","marks":["律令","実例","ゲームの都合"],"note":"大同2年（807）に、准位が従七位から従五位に引き上げられた。"},{"name":"命婦","marks":["律令","慣例"]},{"name":"典膳","junni":"従五位","marks":["律令","ゲームの都合"]},{"name":"典縫","junni":"従五位","marks":["律令","ゲームの都合"]}],"kouhi":[{"name":"更衣","marks":["ゲームの都合"],"note":"更衣の位は、ふつう五位だった。"}],"examples":[{"who":"橘恭子・大江慶子","post":"掌侍","text":"応和元年（961）、権掌侍・従五位下から掌侍に任じられた（『西宮記』の裏書）。"}],"display":{"head":"垂髪（丈に余る）","robe":"無紋の唐衣","train":"裾濃の裳","item":"衵扇","belt":"打衣・表着"}},
  {"n":9,"era":"内命婦","defaultPost":"掌侍","posts":[{"name":"掌侍","junni":"従五位（807年から）","marks":["律令","ゲームの都合"]},{"name":"命婦","marks":["律令","慣例"]},{"name":"典膳","junni":"従五位","marks":["律令","ゲームの都合"]},{"name":"典縫","junni":"従五位","marks":["律令","ゲームの都合"]}],"kouhi":[{"name":"更衣","marks":["実例","ゲームの都合"],"note":"更衣の位は、ふつう五位だった。"}],"examples":[{"who":"藤原鮮子","post":"更衣","text":"醍醐天皇の更衣で、代明親王の母。位は従五位上。"}],"display":{"head":"垂髪（丈に余る）","robe":"無紋の唐衣","train":"裾濃の裳","item":"衵扇","belt":"打衣・表着"}},
  {"n":10,"era":"内命婦","defaultPost":"掌侍","posts":[{"name":"掌侍","junni":"従五位（807年から）","marks":["ゲームの都合"],"note":"准位は禄の目安で、本人の位は准位より高くなることがあった。"},{"name":"命婦","marks":["律令","慣例"]}],"kouhi":[{"name":"更衣","marks":["ゲームの都合"],"note":"更衣の位は、ふつう五位だった。"}],"examples":[],"display":{"head":"垂髪（鬢批ぎ）","robe":"無紋の五重の唐衣","train":"裾濃の裳","item":"衵扇","belt":"打衣・表着"}},
  {"n":11,"era":"内命婦","defaultPost":"掌侍","posts":[{"name":"掌侍","junni":"従五位（807年から）","marks":["ゲームの都合"],"note":"准位は禄の目安で、本人の位は准位より高くなることがあった。"},{"name":"命婦","marks":["律令","慣例"]}],"kouhi":[{"name":"更衣","marks":["ゲームの都合"],"note":"更衣の位は、ふつう五位だった。"}],"examples":[],"display":{"head":"垂髪（鬢批ぎ）","robe":"無紋の五重の唐衣","train":"裾濃の裳","item":"衵扇","belt":"打衣・表着"}},
  {"n":12,"era":"内命婦","defaultPost":"典侍","posts":[{"name":"典侍","junni":"従四位（807年から）","marks":["律令","実例","ゲームの都合"],"note":"大同2年（807）に、准位が従六位から従四位に引き上げられた。"},{"name":"典蔵","junni":"従四位","marks":["律令","実例","ゲームの都合"]}],"kouhi":[{"name":"更衣","marks":["ゲームの都合"],"note":"四位まで進む更衣は、まれだった。"},{"name":"女御","marks":["ゲームの都合"],"note":"初期の女御は、四位・五位の人が多かった。"}],"examples":[{"who":"和気広虫","post":"典蔵","text":"女孺の出身で、従四位下で典蔵になり、のち典侍に進んだ。奈良時代から平安初めの人。"},{"who":"藤原豊子","post":"典侍","text":"寛仁3年（1019）の加階の記録（『大日本史料』所収）に「従四位下藤豊子　御乳母典侍」とある（加階の前の位か後の位かは分からない）。"}],"display":{"head":"垂髪（鬢批ぎ）","robe":"織物の唐衣","train":"大海の摺裳","item":"衵扇","belt":"五重の袿"}},
  {"n":13,"era":"内命婦","defaultPost":"典侍","posts":[{"name":"典侍","junni":"従四位（807年から）","marks":["律令","実例"]},{"name":"典蔵","junni":"従四位","marks":["律令","ゲームの都合"]}],"kouhi":[{"name":"更衣","marks":["ゲームの都合"],"note":"四位まで進む更衣は、まれだった。"},{"name":"女御","marks":["ゲームの都合"],"note":"初期の女御は、四位・五位の人が多かった。"}],"examples":[{"who":"和気広虫","post":"典侍","text":"延暦8年（789）に、典侍・従四位上として勅を伝えた。"}],"display":{"head":"垂髪（鬢批ぎ）","robe":"織物の唐衣","train":"大海の摺裳","item":"衵扇","belt":"五重の袿"}},
  {"n":14,"era":"内命婦","defaultPost":"典侍","posts":[{"name":"典侍","junni":"従四位（807年から）","marks":["ゲームの都合"]},{"name":"尚膳","junni":"正四位","marks":["律令","ゲームの都合"],"note":"尚膳の少長谷女王は、准位より高い従三位を帯びていた。"},{"name":"尚縫","junni":"正四位","marks":["律令","ゲームの都合"]}],"kouhi":[{"name":"女御","marks":["ゲームの都合"],"note":"初期の女御は、四位・五位の人が多かった。"}],"examples":[],"display":{"head":"垂髪（鬢批ぎ）","robe":"織物の唐衣（縫物・置口）","train":"大海の摺裳","item":"衵扇（泥絵）","belt":"五重の袿"}},
  {"n":15,"era":"内命婦","defaultPost":"典侍","posts":[{"name":"典侍","junni":"従四位（807年から）","marks":["実例","ゲームの都合"]},{"name":"尚膳","junni":"正四位","marks":["律令","ゲームの都合"]},{"name":"尚縫","junni":"正四位","marks":["律令","ゲームの都合"]}],"kouhi":[{"name":"女御","marks":["ゲームの都合"],"note":"初期の女御は、四位・五位の人が多かった。"}],"examples":[{"who":"和気広虫","post":"典侍","text":"延暦18年（799）に、典侍・正四位上で没した（日本国語大辞典だけは正四位下とする）。"}],"display":{"head":"垂髪（鬢批ぎ）","robe":"織物の唐衣（縫物・置口）","train":"大海の摺裳","item":"衵扇（泥絵）","belt":"五重の袿"}},
  {"n":16,"era":"上﨟","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["律令","実例"],"note":"大同2年（807）に、准位が従五位から従三位に引き上げられた。"},{"name":"典侍","junni":"従四位（807年から）","marks":["実例","ゲームの都合"],"note":"天皇の乳母の典侍には、従三位に進む人もいた。"}],"kouhi":[{"name":"女御","marks":["実例","ゲームの都合"],"note":"のちには、入内と同時に従三位を受けるようになった。"}],"examples":[{"who":"藤原美都子","post":"尚侍","text":"尚侍で従三位。"},{"who":"藤原彰子","post":"女御","text":"長保元年（999）に従三位に叙せられ、一条天皇の女御となった。"},{"who":"藤原穏子","post":"女御","text":"『日本紀略』延長元年（923）に「女御従三位藤原朝臣穏子を中宮と為す」とある。"},{"who":"上毛野滋子","post":"典侍","text":"藤原良房の家に仕えたのち典侍になり、従三位に進んだ。"},{"who":"橘徳子（橘三位）","post":"典侍","text":"一条天皇の乳母で典侍。長保2年（1000）に従三位。"},{"who":"大弐三位（藤原賢子）","post":"典侍","text":"紫式部の娘。後冷泉天皇の乳母で、天皇の即位とともに従三位・典侍になった。"}],"display":{"head":"髪上げ（厳儀）","robe":"青色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"五重の袿"}},
  {"n":17,"era":"上﨟","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["実例","ゲームの都合"]},{"name":"尚蔵","junni":"正三位","marks":["律令"]}],"kouhi":[{"name":"女御","marks":["ゲームの都合"],"note":"のちには、入内と同時に従三位を受けるようになった。"}],"examples":[{"who":"藤原淑子","post":"尚侍","text":"尚侍で正三位から、宇多天皇の即位にともない一挙に従一位に昇った。"},{"who":"上毛野滋子","post":"典侍","text":"典侍で、元慶3年（879）に正三位に進んだ。"}],"display":{"head":"髪上げ（厳儀）","robe":"青色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"物の具"}},
  {"n":18,"era":"上﨟","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["実例","ゲームの都合"],"note":"准位を超えて二位に進む尚侍もいた。"}],"kouhi":[{"name":"女御","marks":["実例","ゲームの都合"]}],"examples":[{"who":"藤原登子","post":"尚侍","text":"尚侍で従二位。天延3年（975）に尚侍のまま没した。"},{"who":"藤原安子・藤原元子・藤原義子・藤原尊子・藤原延子","post":"女御","text":"どれも女御で従二位。安子は村上天皇、元子・義子・尊子は一条天皇、延子は後朱雀天皇の女御。"}],"display":{"head":"髪上げ（厳儀）","robe":"青色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"物の具"}},
  {"n":19,"era":"上﨟","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["実例","ゲームの都合"]}],"kouhi":[{"name":"女御","marks":["ゲームの都合"]}],"examples":[{"who":"藤原綏子","post":"尚侍","text":"尚侍で正二位。"}],"display":{"head":"髪上げ（厳儀）","robe":"青色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"物の具"}},
  {"n":20,"era":"上﨟","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["実例","ゲームの都合"],"note":"尚侍で従一位は、辞典が「破格」と書くほどまれだった。"}],"kouhi":[{"name":"中宮","marks":["ゲームの都合"],"note":"后には、令にも位の定めが無かった。"}],"examples":[{"who":"藤原淑子","post":"尚侍","text":"尚侍で従一位。辞典は「尚侍で従一位というのは破格」と書く。"},{"who":"源倫子","post":null,"text":"藤原道長の妻。寛弘5年（1008）に、無官の女性として異例の従一位に叙された。"},{"who":"藤原古子・藤原生子","post":"女御","text":"女御のまま従一位になった（古子は清和天皇の即位のとき、生子は従一位・准三宮）。"}],"display":{"head":"髪上げ（厳儀）","robe":"赤色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"物の具"}},
  {"n":21,"era":"極位","defaultPost":"尚侍","posts":[{"name":"尚侍","junni":"従三位（807年から）","marks":["ゲームの都合"],"note":"女官の正一位は、亡くなったあとに贈られた例（藤原淑子・藤原美都子）があり、ほかの例は見つかっていない。"}],"kouhi":[{"name":"中宮","marks":["ゲームの都合"],"note":"后には、令にも位の定めが無かった。"}],"examples":[{"who":"藤原淑子・藤原美都子","post":"尚侍","text":"どちらも尚侍で、亡くなったあとに正一位を贈られた（美都子は文徳天皇の即位のとき）。"},{"who":"藤原宮子","post":null,"text":"聖武天皇の母。神亀元年（724）の勅に「正一位藤原夫人」とあり、生きているうちに正一位だった。后の側の人で、女官ではない。"}],"display":{"head":"髪上げ（厳儀）","robe":"赤色の唐衣（禁色）","train":"地摺の裳（禁色）","item":"衵扇（泥絵）","belt":"物の具"}},
];

/** 后妃を選んだときの装束の名（段では変えない） */
export const JOSEI_KOUHI_DISPLAY: Readonly<Record<string, Record<JoseiPart, string>>> = {
  "更衣": {"head":"垂髪","robe":"小袿（無紋）","train":"なし","item":"衵扇","belt":"五重の袿"},
  "女御": {"head":"垂髪","robe":"小袿（織物）","train":"なし","item":"衵扇","belt":"五重の袿"},
  "中宮": {"head":"垂髪","robe":"小袿（二陪織物）","train":"なし","item":"衵扇","belt":"五重の袿"},
};

export const JOSEI_PART_LABEL: Record<JoseiPart, string> = {"head":"髪","robe":"唐衣","train":"裳","item":"扇","belt":"重ね"};

/** 装束の段。mark：史＝史料にある／順＝物は史料にあるが上下の順は絵の都合／絵＝絵の都合 */
export const JOSEI_PART_LEVELS: Readonly<Record<JoseiPart, readonly { name: string; full: string; mark: '史' | '順' | '絵' }[]>> = {
  "head": [{"name":"結い髪","full":"短めの髪を後ろで結う","mark":"絵"},{"name":"垂髪","full":"垂髪","mark":"史"},{"name":"髪上げ（白い元結）","full":"髪上げ・白い元結","mark":"史"},{"name":"髪上げ（釵子）","full":"髪上げ・釵子","mark":"史"},{"name":"垂髪（丈に余る）","full":"丈に余る垂髪","mark":"順"},{"name":"垂髪（鬢批ぎ）","full":"垂髪に鬢批ぎ","mark":"順"},{"name":"髪上げ（厳儀）","full":"厳儀の髪上げ（髻に櫛・釵子・額の飾り）","mark":"史"}],
  "robe": [{"name":"唐衣なし","full":"唐衣なし（袿・衵だけ）","mark":"絵"},{"name":"纐纈の唐衣","full":"纐纈の唐衣","mark":"史"},{"name":"平絹の唐衣","full":"平絹の唐衣","mark":"史"},{"name":"無紋の唐衣","full":"無紋の唐衣（青色・蘇芳）","mark":"史"},{"name":"無紋の五重の唐衣","full":"無紋の五重の唐衣（襲ねは綾）","mark":"順"},{"name":"織物の唐衣","full":"織物（有紋）の唐衣","mark":"史"},{"name":"織物の唐衣（縫物・置口）","full":"葡萄染などの織物の唐衣に縫物・置口","mark":"順"},{"name":"青色の唐衣（禁色）","full":"青色の織物の唐衣（禁色）","mark":"史"},{"name":"赤色の唐衣（禁色）","full":"赤色の織物の唐衣（禁色）","mark":"順"}],
  "train": [{"name":"無地の裳","full":"無地の短い裳","mark":"絵"},{"name":"纐纈の裳","full":"纐纈・目染の裳","mark":"史"},{"name":"裾濃の裳","full":"裾濃（下濃）の裳","mark":"史"},{"name":"大海の摺裳","full":"大海の摺裳","mark":"史"},{"name":"地摺の裳（禁色）","full":"地摺の裳（禁色）","mark":"史"}],
  "item": [{"name":"扇なし","full":"持たない","mark":"絵"},{"name":"蝙蝠","full":"蝙蝠（紙の扇）","mark":"絵"},{"name":"檜扇","full":"彩色の少ない檜扇","mark":"絵"},{"name":"衵扇","full":"彩色した衵扇","mark":"順"},{"name":"衵扇（泥絵）","full":"泥絵の衵扇","mark":"絵"}],
  "belt": [{"name":"単・衵","full":"単と袴に衵","mark":"絵"},{"name":"袿重ね","full":"袿を重ねる（褻の姿）","mark":"史"},{"name":"打衣・表着","full":"打衣と表着を加える（晴の一式）","mark":"史"},{"name":"五重の袿","full":"織物の表着・五重の袿","mark":"順"},{"name":"物の具","full":"領巾・裙帯を加えた物の具","mark":"順"}],
};

export const JOSEI_ERAS: readonly { name: string; from: number; to: number; text: string }[] = [
  {"name":"宮人","from":1,"to":7,"text":"宮人は令の語で、本来は後宮の女官全体（上の段の職の人も含む）を指す（伊集院ほか2014）。衣服令の制服条は無位の女性官人を宮人と呼ぶ。下の段だけの呼び名に使うのはゲームの都合。"},
  {"name":"内命婦","from":8,"to":15,"text":"後宮職員令 第16条で、本人が五位以上の女性を内命婦という。8段（従五位下）から五位に入るので、男性版の殿上人の節目と重なる。三位以上も内命婦だが、16段からは次の呼び名にする。"},
  {"name":"上﨟","from":16,"to":20,"text":"禁秘抄（鎌倉時代の初め、1221ごろ）は二位・三位の典侍を上﨟とする（世界大百科「女房」）。上﨟・中﨟・下﨟は出身の家による区分で、鎌倉初めの区分を平安中期に当てるのは推定である。三位から上の段の呼び名にするのはゲームの都合。"},
  {"name":"極位","from":21,"to":21,"text":"男性版と同じ呼び名。位の名なので男女で共通に使える。"},
];

/** 位階表の下に1か所だけ出す注。needsArt は肖像がそろってから出す */
export const JOSEI_NOTES: readonly { text: string; needsArt?: boolean }[] = [
  {"text":"段の割り当てにはゲームの都合がある。女官の准位には上・下の階が無いので、同じ職を2つの段に置いたところがある。准位を超える段にも、実例のある内侍司の職（典侍・尚侍）を続けて置いたところがある。采女は禄令の准位が少初位で2段（八位）より低いが、西宮記の采女の纐纈の唐衣に合わせて2段に置いた。"},
  {"text":"女官には、男の官のような官位相当が無い。表の准位は、禄令が禄（給与）を出す目安として決めた位で、本人の位は准位とは別に授けられた（尚膳の准位は正四位だが、少長谷女王は従三位を帯びていた）。"},
  {"text":"内侍司（尚侍・典侍・掌侍）は、大同2年（807）に引き上げられ延喜式に定着した准位を使った。蔵司の尚蔵・典蔵は養老令と延喜式で同じ値である。ほかの司と掌蔵は養老禄令の准位である。"},
  {"text":"女性の位は、1段ずつより飛んで上がることが多かった。9世紀からは、無位から一気に従五位下になるのがふつうで、正三位から一挙に従一位になった例もある。そのわけは、乳母・后の母など天皇や后との縁や、行事の賞だった。"},
  {"text":"女孺から女蔵人・命婦・掌侍・典侍・尚侍と順に上がる一本の道を示す史料・研究は見つかっていない。確かな昇任の例は、掌侍から典侍（961）と、典侍から尚侍（9世紀）である。天皇の乳母が典侍になる例も多く、三位に進んだ人もいる。"},
  {"text":"一条天皇のころ、後宮十二司のうち官として働いていたのは内侍司だけで、ほかの司は10世紀半ばまでに任官の記録が消える。清少納言や紫式部の時代に、尚膳や典薬がいたわけではない。"},
  {"text":"后妃は、父の家の格によってなるのがふつうだった。更衣は納言以下の家の娘、女御は摂関・大臣の娘がなるのがふつうで、下の女官から位を上がって后になる道は、平安中期には見られない（尚侍から后に進んだ摂関家の娘は、はじめから尚侍に就いた）。ゲームでは、選べば成れるようにしている。"},
  {"text":"皇后・中宮には令にも位の定めが無い。位階の段に乗らないと考えられ、最上段に置くのはゲームの都合である。律令の后妃（妃・夫人・嬪）は平安初期に絶えたので、選ぶ候補には入れていない。"},
  {"text":"令の衣服令には女性にも位の色の定めがあったが、平安中期の女房装束には、男性の袍のような位で決まる色の段は見られない。身分の差は唐衣の生地（無紋か織物か）と禁色（赤色・青色の織物の唐衣、地摺の裳）に表れ、許しは本人の位より父の官職で決まる傾向があった。「赤色」「青色」は赤白橡・青白橡と考えられており、真っ赤・真っ青ではない。"},
  {"text":"髪上げや領巾・裙帯は、位ではなく給仕や儀式の役と場のしるしである。扇には、位による差の根拠が見つからない。"},
  {"text":"后妃を選んだときの絵は、唐衣・裳を着けない小袿の「主人の装い」にした。中宮の小袿は本文の例による。女御は唐衣・裳を着けない袿姿が本文にあるが、小袿を着た記述は見つからない。更衣の装束は記述が見つからず、推し量りである。","needsArt":true},
  {"text":"唐衣は、唐衣の史料に合わせて並べた。3〜7段の平絹の唐衣は西宮記の女蔵人の装束、8〜9段の無紋の唐衣は紫式部日記の内裏の掌侍（左衛門の内侍）の「青色の無紋の唐衣」と命婦（左京）の「柳の無紋の唐衣」、12〜13段の織物の唐衣は紫式部日記の「色聴されたるは、織物の唐衣」による。10〜11段の無紋の五重の唐衣と、14〜15段の縫物・置口のある織物の唐衣は、絵の順に置いたもので、位の差を示す史料ではない。このため、4〜13段の唐衣の Lv は男性版の袍の Lv と合わない。裳は、4〜7段を西宮記の女蔵人の「下濃裳」（裾濃の裳）に合わせた。そのままでは纐纈の裳がどの段にも使われなくなるので、采女を置いた2段と、その次の3段を、西宮記の采女の「同裳」（纐纈の裳）にした。このため、2〜7段の裳の Lv も男性版の裾の Lv と合わない。","needsArt":true},
];

export const JOSEI_SOURCES: Readonly<Record<string, string>> = {
  "kansei_kokyu": "官制大観「後宮職員令」現代語訳",
  "kb_chuugu": "コトバンク「中宮」",
  "kb_fumi": "コトバンク「書司」",
  "kb_hyoushi": "コトバンク「兵司」（日国）",
  "kb_ishi": "コトバンク「闈司」",
  "kb_kamori": "コトバンク「掃司」",
  "kb_kashiwade": "コトバンク「膳司」",
  "kb_kougou": "コトバンク「皇后」（世界大百科）",
  "kb_koui": "コトバンク「更衣」（日国・世界大百科ほか）",
  "kb_kuranojou": "コトバンク「掌蔵」（日国）",
  "kb_kuranokami": "コトバンク「尚蔵」",
  "kb_kuranosuke": "コトバンク「典蔵」",
  "kb_kuranotsukasa": "コトバンク「蔵司」",
  "kb_kusuri": "コトバンク「薬司」",
  "kb_menoto": "コトバンク「乳母」（世界大百科）",
  "kb_moitori": "コトバンク「水司」",
  "kb_moitori2": "コトバンク「主水の司」（日国 語義②）",
  "kb_myobu": "コトバンク「命婦」（デジタル大辞泉・日国・日本大百科・世界大百科・山川）",
  "kb_naishi": "コトバンク「内侍」",
  "kb_naishinojou": "コトバンク「掌侍」（デジタル大辞泉・日国）",
  "kb_naishinotsukasa": "コトバンク「内侍司」（世界大百科）",
  "kb_nui": "コトバンク「縫司」",
  "kb_nui2": "コトバンク「縫の司」（日国）",
  "kb_nyoju": "コトバンク「女孺」（世界大百科・ブリタニカ）",
  "kb_nyoju2": "コトバンク「女嬬」（デジタル大辞泉・日国）",
  "kb_nyokan": "コトバンク「女官」（マイペディア・日本大百科）",
  "kb_nyokurodo": "コトバンク「女蔵人」（デジタル大辞泉・日国・世界大百科）",
  "kb_nyougo": "コトバンク「女御」（世界大百科・山川・日国）",
  "kb_sake": "コトバンク「酒司」",
  "kb_shoji": "コトバンク「尚侍」（デジタル大辞泉・日国）",
  "kb_shousho": "コトバンク「尚書」（日国 語義②）",
  "kb_shouyaku": "コトバンク「尚薬」",
  "kb_shouzen": "コトバンク「尚膳」（世界大百科〈旧版〉「内膳司」の項の言及）",
  "kb_teishi": "コトバンク「藤原定子」",
  "kb_ten_i": "コトバンク「典闈」（日国）",
  "kb_tenden": "コトバンク「典殿」（日国）",
  "kb_tenji": "コトバンク「典侍」（デジタル大辞泉・日国）",
  "kb_tensho": "コトバンク「典書」",
  "kb_tenyaku": "コトバンク「典薬」（日国 語義③）",
  "kb_tenzen": "コトバンク「典膳」",
  "kb_tonomori": "コトバンク「殿司」",
  "kb_uchimyobu": "コトバンク「内命婦」",
  "kb_uneme": "コトバンク「采女」",
  "okajima2022": "岡島陽子「後宮十二司の解体―蔵司・書司を中心に」『洛北史学』24、2022",
  "piggott2013": "伊集院葉子・義江明子・J.R.Piggott「日本令にみるジェンダー その(2) 後宮職員令(上)」『専修史学』55、2013",
  "piggott2014": "伊集院葉子・義江明子・J.R.Piggott「日本令にみるジェンダー その(3) 後宮職員令(下)」『専修史学』57、2014",
};
