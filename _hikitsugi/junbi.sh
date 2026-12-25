#!/bin/bash
# クラウド（Ubuntu）の準備。リポジトリの根元で1回だけ流す：bash _hikitsugi/junbi.sh
#   ../kt に、検査とビルドに使う作業ツリーを作る。この場所（道具と説明）は、別のコミットに切り替えない
cd "$(dirname "$0")/.." || exit 1

echo "1 main と、変更の本体を取る"
git fetch -q origin +refs/heads/main:refs/remotes/origin/main +refs/heads/refactor/2-4:refs/remotes/origin/refactor/2-4 || exit 1
[ -d ../kt ] || git worktree add --detach ../kt origin/main || exit 1

echo "2 部品を入れる（同時に3つ）"
(cd ../kt && npm ci --no-audit --no-fund 2>&1 | tail -3) &
(python3 -m pip install -q playwright pillow numpy 2>/dev/null || python3 -m pip install -q --break-system-packages playwright pillow numpy) &
([ -n "$(fc-list :lang=ja 2>/dev/null | head -1)" ] || { apt-get update -qq; apt-get install -y -qq fonts-noto-cjk; } >/dev/null 2>&1) &
wait

echo "3 そろったか"
ng=0
ok() { if eval "$2" >/dev/null 2>&1; then echo "  ○ $1"; else echo "  ✘ $1"; ng=1; fi; }
ok "main の版" "git rev-parse origin/main"
ok "変更の本体（2〜4回目）" "git cat-file -e 7b294e1c && git cat-file -e eb875d81 && git cat-file -e c88c3150"
ok "npm の部品" "test -e ../kt/node_modules/vite/package.json"
ok "Python の部品" "python3 -c 'import playwright, PIL, numpy'"
ok "Chrome" "test -x \"\${CHROME_PATH:-\$(command -v google-chrome)}\""
ok "日本語の字体（無くても比べはできる）" "test -n \"\$(fc-list :lang=ja | head -1)\""
echo "main は $(git rev-parse --short=8 origin/main)"
exit $ng
