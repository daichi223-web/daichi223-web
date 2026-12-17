/**
 * みんなの都の集計（ホームの1行と /kyoto で共通）。前に読んだ控えをすぐ返し、2分を過ぎていれば裏で読み直す。
 * state：loading＝控えが無く読んでいる／ready＝summary がある／none＝出せない端末（お試し・未登録・学年の無い登録）／error＝控えも無く読めない
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  HOME_SUMMARY_REFRESH_MS,
  fetchHomeSummary,
  readHomeSummary,
  type HomeSummary,
} from "@/lib/ranking";
import { isGuest } from "@/lib/guest";
import { writeShukke } from "@/lib/shugyo";

type State = "loading" | "ready" | "none" | "error";

export function useHomeSummary(): {
  summary: HomeSummary | null;
  state: State;
  reload: () => void;
} {
  const off = isGuest();
  const [first] = useState(() => (off ? null : readHomeSummary()));
  const [summary, setSummary] = useState<HomeSummary | null>(
    first?.summary ?? null,
  );
  const [state, setState] = useState<State>(
    off || (first && !first.summary) ? "none" : first ? "ready" : "loading",
  );
  const alive = useRef(true);

  const load = useCallback(() => {
    fetchHomeSummary()
      .then((s) => {
        // 出家・還俗（ほかの端末で変えたときも）をホームの位階に反映する
        if (s?.kind === "student") writeShukke(s.shukke, s.shugyo);
        if (!alive.current) return;
        setSummary(s);
        setState(s ? "ready" : "none");
      })
      .catch(() => {
        // 読めないときは控えのまま
        if (alive.current) setState((v) => (v === "loading" ? "error" : v));
      });
  }, []);

  useEffect(() => {
    alive.current = true;
    const fresh =
      first &&
      (first.summary === null ||
        Date.now() - first.at < HOME_SUMMARY_REFRESH_MS);
    if (!off && !fresh) load();
    return () => {
      alive.current = false;
    };
  }, [off, first, load]);

  const reload = useCallback(() => {
    setState("loading");
    load();
  }, [load]);
  return { summary, state, reload };
}
