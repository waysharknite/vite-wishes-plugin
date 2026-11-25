// Место в коде для каждого DOM-элемента: в dev плагин дописывает к JSX-тегам вроде `<div>` атрибут
// `data-wish-source="src/App.tsx:12:5"`. Так источник известен в любом JSX-фреймворке и в React 19,
// где `_debugSource` у fiber больше нет.
import MagicString from 'magic-string';
import { parseSync } from 'oxc-parser';

export const SOURCE_ATTR = 'data-wish-source';

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
}

function walk(node: Node, visit: (node: Node) => void) {
  visit(node);
  for (const key in node) {
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) walk(item, visit);
    } else if (isNode(value)) {
      walk(value, visit);
    }
  }
}

/** Смещение в строке → `строка:столбец` (оба с 1, как в редакторе). */
function locator(code: string) {
  const starts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') starts.push(i + 1);
  return (offset: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return `${lo + 1}:${offset - starts[lo]! + 1}`;
  };
}

/** HTML-тег (`div`, `svg`, `my-element`), а не компонент: компонент может не передать атрибут в DOM. */
function isHostTag(name: unknown): boolean {
  return isNode(name) && name.type === 'JSXIdentifier' && /^[a-z]/.test(name.name as string);
}

function hasSourceAttr(attributes: unknown): boolean {
  return (
    Array.isArray(attributes) &&
    attributes.some(
      (attr) =>
        isNode(attr) &&
        attr.type === 'JSXAttribute' &&
        isNode(attr.name) &&
        attr.name.name === SOURCE_ATTR,
    )
  );
}

/**
 * Дописывает `data-wish-source` к HTML-тегам JSX. `file` — путь для атрибута (от корня проекта).
 * Нет JSX или файл не разобрался — `null`, код идёт дальше без изменений.
 */
export function annotateJsx(code: string, filename: string, file: string) {
  if (!code.includes('<')) return null;
  const { program, errors } = parseSync(filename, code, { lang: filename.endsWith('.jsx') ? 'jsx' : 'tsx' });
  if (errors.length) return null;
  const at = locator(code);
  const s = new MagicString(code);
  walk(program as unknown as Node, (node) => {
    if (node.type !== 'JSXOpeningElement' || !isHostTag(node.name)) return;
    if (hasSourceAttr(node.attributes)) return;
    const name = node.name as Node;
    s.appendLeft(name.end, ` ${SOURCE_ATTR}="${file}:${at(node.start)}"`);
  });
  if (!s.hasChanged()) return null;
  return { code: s.toString(), map: s.generateMap({ source: filename, hires: 'boundary' }) };
}
