import { Link } from "react-router-dom";

/** 決まった経路に無いアドレスを開いたとき */
export default function NotFound() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-5 px-6 text-center" data-testid="not-found">
      <h1 className="text-lg font-black">このページは見つかりません</h1>
      <Link to="/" className="rounded-lg bg-rw-ink px-5 py-3 text-sm font-black text-rw-paper no-underline">
        ホームへ
      </Link>
    </main>
  );
}
