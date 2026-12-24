"""生成物を書く前の確かめ。

元の資料が見つからないとき、作ったものが空か前より大きく減るときに、今ある生成物を上書きしないで止まる。
"""
import json
import sys


def need(*dirs):
    """読む場所が無ければ、何も書かずに止まる。"""
    missing = [str(d) for d in dirs if not d.exists()]
    if missing:
        sys.exit('✘ 読む場所が見つからないので、何も書かずに止まりました：\n   ' + '\n   '.join(missing))


def write_json(path, data):
    """件数が0か、今あるファイルより1割を超えて減るなら書かない（減らしてよいときは --less を付ける）。"""
    before = len(json.loads(path.read_text(encoding='utf-8'))) if path.exists() else 0
    if '--less' not in sys.argv and (len(data) == 0 or len(data) < before * 0.9):
        sys.exit(f'✘ {path.name} が {before} 件から {len(data)} 件に減るので、書かずに止まりました（減らしてよければ --less を付ける）')
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
