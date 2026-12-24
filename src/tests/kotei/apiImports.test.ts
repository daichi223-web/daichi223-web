/**
 * api/ から読むファイルの書き方。Vercel の Node は、道筋の末尾の .js を補わず、種類を書かない JSON の読み込みを断る。
 * 型検査・ビルド・ほかのテストは、どちらの書き忘れも見つけられないので、ここで見る
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const IMPORT = /^\s*(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"](\s*with\s*\{[^}]*\})?/gm;

function walk() {
  const seen = new Set<string>();
  const bad: string[] = [];
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const name = relative(ROOT, file).replace(/\\/g, '/');
    const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    for (const m of src.matchAll(IMPORT)) {
      const [, typeOnly, spec, withJson] = m;
      if (typeOnly) continue;
      if (spec.startsWith('@/')) bad.push(`${name}: ${spec}（@/ は使えない）`);
      if (!spec.startsWith('.')) continue;
      if (spec.endsWith('.json')) {
        if (!withJson) bad.push(`${name}: ${spec}（with { type: "json" } が無い）`);
        continue;
      }
      if (!spec.endsWith('.js')) {
        bad.push(`${name}: ${spec}（末尾の .js が無い）`);
        continue;
      }
      const ts = resolve(dirname(file), spec.replace(/\.js$/, '.ts'));
      if (!existsSync(ts)) bad.push(`${name}: ${spec}（ファイルが無い）`);
      else visit(ts);
    }
  };
  for (const f of readdirSync(resolve(ROOT, 'api'))) if (f.endsWith('.ts')) visit(resolve(ROOT, 'api', f));
  return { files: seen.size, bad };
}

describe('api/ から読むファイル', () => {
  const r = walk();
  it('道筋は .js で終わり、JSON は種類を書く', () => expect(r.bad).toEqual([]));
  it('api/ の外の共用ファイルまでたどれている', () => expect(r.files).toBeGreaterThan(45));
});
