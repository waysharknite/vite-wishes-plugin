import { describe, expect, it } from 'vitest';
import { annotateJsx } from '../src/source';

const run = (code: string, name = 'App.tsx') => annotateJsx(code, `/p/src/${name}`, `src/${name}`)?.code;

describe('annotateJsx', () => {
  it('дописывает место к HTML-тегам', () => {
    const code = 'export const A = () => (\n  <div className="a">\n    <span>hi</span>\n  </div>\n);\n';
    expect(run(code)).toBe(
      'export const A = () => (\n' +
        '  <div data-wish-source="src/App.tsx:2:3" className="a">\n' +
        '    <span data-wish-source="src/App.tsx:3:5">hi</span>\n' +
        '  </div>\n);\n',
    );
  });

  it('не трогает компоненты, фрагменты и member-теги', () => {
    const code = 'const A = () => <><Card /><motion.div /><ui.x /></>;\n';
    expect(run(code)).toBeUndefined();
  });

  it('считает столбцы в символах, а не байтах (кириллица)', () => {
    const code = "const t = 'Привет, мир';\nconst A = () => <p>{t} — ёлка</p>;\n";
    expect(run(code)).toContain('<p data-wish-source="src/App.tsx:2:17">');
  });

  it('понимает TypeScript в .tsx', () => {
    const code =
      'function f<T,>(x: T): T { return x as T; }\n' +
      'export const A = ({ n }: { n: number }) => <b>{f<number>(n)}</b>;\n';
    expect(run(code)).toContain('<b data-wish-source="src/App.tsx:2:44">');
  });

  it('разбирает .jsx', () => {
    expect(run('export const A = () => <i />;\n', 'A.jsx')).toContain(
      '<i data-wish-source="src/A.jsx:1:24" />',
    );
  });

  it('не дублирует атрибут и пропускает файлы с ошибкой разбора', () => {
    expect(run('const A = () => <a data-wish-source="x" />;\n')).toBeUndefined();
    expect(run('const A = () => <div>;\n')).toBeUndefined();
  });

  it('отдаёт source map', () => {
    const result = annotateJsx('const A = () => <a />;\n', '/p/src/A.tsx', 'src/A.tsx');
    expect(result?.map.mappings).toBeTruthy();
  });
});
