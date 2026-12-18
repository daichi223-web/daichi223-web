import { SUGATAS, SUGATA_LABEL, useSugata } from '@/lib/sugata';
import { JOSEI_PORTRAITS_READY } from '@/lib/nobleData';

// あなたのキャラの「姿」（テーマ画面）。見た目は絵の雰囲気（PortraitTonePicker）と同じピル。
export function SugataPicker({ className = '' }: { className?: string }) {
  const [sugata, setSugata] = useSugata();
  return (
    <div className={className}>
      <div className="flex gap-2 flex-wrap" role="group" aria-label="姿">
        {SUGATAS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setSugata(value)}
            aria-pressed={sugata === value}
            className="px-2.5 py-1 rounded-full text-[11px] font-bold border-2 transition"
            style={{
              borderColor: sugata === value ? 'var(--rw-primary)' : 'var(--rw-rule)',
              background: sugata === value ? 'var(--rw-primary-soft)' : 'transparent',
              color: sugata === value ? 'var(--rw-primary)' : 'var(--rw-ink-soft)',
            }}
          >
            {SUGATA_LABEL[value]}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[10px] text-rw-ink-soft leading-snug">
        {sugata === 'miyazukae' ? '女官や后妃として位を上がります。' : '男性の官職で位を上がります。'}
        点数と位は共通なので、いつ替えても進み具合は変わりません。
        {sugata === 'miyazukae' && !JOSEI_PORTRAITS_READY && '（宮仕えの道の肖像は準備中。いまは殿上の道の絵で出ます）'}
      </p>
    </div>
  );
}

export default SugataPicker;
