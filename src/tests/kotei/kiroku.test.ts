// 学習の記録（learning_events）の行は、順位表・都・宿題・修行・先生の口調の数え方の入力になる。
// 記録を送る所（logEvent の呼び出し）の数と、行の形（領域・操作・対象・形式・付ける項目）が、組み直しで替わらないかを見張る。
// 意図して替えたときだけ、一覧を作り直す： KOTEI=write npx vitest run src/tests/kotei/kiroku.test.ts
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../..');
const FILE = path.join(__dirname, 'kiroku.json');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'tests' ? [] : sources(p);
    return /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

/** 値の書き方を1行にする（文字列はそのまま、条件つきは両方、ほかは「式」） */
function valueOf(e: ts.Expression): string {
  if (ts.isStringLiteralLike(e)) return JSON.stringify(e.text);
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) return valueOf(e.expression);
  if (ts.isConditionalExpression(e)) return `${valueOf(e.whenTrue)}か${valueOf(e.whenFalse)}`;
  if (e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword) return e.getText();
  return '式';
}

/** ctx に付ける項目の名前（条件つきで足すものも含めて、書いてあるものをすべて拾う） */
function names(e: ts.Node, out: Set<string>): Set<string> {
  if (ts.isObjectLiteralExpression(e)) {
    for (const p of e.properties) {
      if (ts.isSpreadAssignment(p)) names(p.expression, out);
      else if (p.name) out.add(p.name.getText().replace(/['"]/g, ''));
    }
    return out;
  }
  ts.forEachChild(e, (c) => void names(c, out));
  return out;
}

function calls(): string[] {
  const rows: string[] = [];
  for (const f of sources(SRC)) {
    const text = fs.readFileSync(f, 'utf8');
    if (!text.includes('logEvent')) continue;
    const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'logEvent') {
        const a = n.arguments[0];
        if (a && ts.isObjectLiteralExpression(a)) {
          rows.push(
            a.properties
              .map((p) => {
                if (ts.isSpreadAssignment(p)) return `…（${[...names(p.expression, new Set())].join('・')}）`;
                const k = p.name!.getText();
                if (k === 'ctx' && ts.isPropertyAssignment(p)) return `ctx（${[...names(p.initializer, new Set())].sort().join('・') || '式'}）`;
                return `${k}=${ts.isPropertyAssignment(p) ? valueOf(p.initializer) : '式'}`;
              })
              .sort()
              .join(' '),
          );
        } else rows.push(`式：${a?.getText().split(/\r?\n/)[0].slice(0, 60) ?? '無し'}`);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return rows.sort();
}

it('学習の記録を送る所の数と、行の形が替わっていない', () => {
  const now = calls();
  if (process.env.KOTEI === 'write') fs.writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`);
  expect(now).toEqual(JSON.parse(fs.readFileSync(FILE, 'utf8')));
});
