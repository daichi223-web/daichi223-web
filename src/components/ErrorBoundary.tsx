import { Component, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

type Props = { children: ReactNode; /** 変わったら、もう一度描いてみる（別のページへ移ったとき） */ resetKey: string };

class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 text-center" data-testid="screen-error">
        <h1 className="text-lg font-black">画面を表示できませんでした</h1>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-rw-ink px-5 py-3 text-sm font-black text-rw-paper"
        >
          もう一度読み込む
        </button>
        <a href="/" className="text-sm font-bold text-rw-ink-soft underline">
          ホームへ
        </a>
      </main>
    );
  }
}

/** 画面の部品が例外で止まったときに、アプリの全体が消えないように受け止める */
export default function ErrorBoundary({ children }: { children: ReactNode }) {
  return <Boundary resetKey={useLocation().pathname}>{children}</Boundary>;
}
