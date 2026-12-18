import { JOSEI_POSTS, JOSEI_SOURCES, type JoseiMark } from '@/lib/kanshokuJoseiData';
import { joseiOptions, joseiStage } from '@/lib/kanshokuJosei';

// 宮仕えの道の職の解説（官職を選ぶシートと位階表で共通）。読みは、表示してよいものだけデータに入っている。
// 「くわしく」に、司・准位・この段に置いた根拠・実例・読みの典拠・出典を出す。

const MARK_TEXT: Record<JoseiMark, string> = {
  律令: '禄令の准位など、律令の決まりに根拠がある。',
  実例: 'この位でこの職・地位だった人がいる。',
  慣例: '平安中期の慣例に根拠がある。',
  ゲームの都合: '史料に根拠が無いか、どの段に置くかをこのアプリで決めた。',
};

export function JoseiKaisetsu({ name, n }: { name: string; n: number }) {
  const post = JOSEI_POSTS[name];
  if (!post) return null;
  const option = joseiOptions(n).find((o) => o.name === name);
  const examples = joseiStage(n).examples.filter((e) => e.post === name);
  return (
    <div>
      <p className="text-[13px] font-black text-rw-ink">
        {name}
        {post.kana && <span className="ml-1.5 text-[10.5px] font-bold text-rw-ink-soft">（{post.kana}）</span>}
      </p>
      <p className="mt-0.5 text-[11.5px] leading-relaxed text-rw-ink-soft">{post.text}</p>
      {option?.note && <p className="mt-0.5 text-[11.5px] leading-relaxed text-rw-ink-soft">{option.note}</p>}
      <details className="mt-1" key={`${n}-${name}`}>
        <summary className="cursor-pointer py-1 text-[11.5px] font-bold text-rw-primary">くわしく</summary>
        <dl className="text-[11px] leading-relaxed text-rw-ink-soft space-y-1">
          <Row label="司">{post.tsukasa}</Row>
          {option?.junni && <Row label="准位">{option.junni}</Row>}
          {option && (
            <Row label="この段の根拠">
              {option.marks.map((m) => (
                <span key={m} className="block"><b className="text-rw-ink">{m}</b>：{MARK_TEXT[m]}</span>
              ))}
            </Row>
          )}
          {examples.length > 0 && (
            <Row label="実例">
              {examples.map((e) => (
                <span key={e.who} className="block"><b className="text-rw-ink">{e.who}</b>：{e.text}</span>
              ))}
            </Row>
          )}
          {post.kanaSource && <Row label="読みの典拠">{post.kanaSource}</Row>}
          <Row label="出典">{post.sources.map((id) => JOSEI_SOURCES[id]).join('、')}</Row>
        </dl>
      </details>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-black text-rw-ink">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

export default JoseiKaisetsu;
