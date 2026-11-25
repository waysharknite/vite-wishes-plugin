// Что за элемент выбран: место в коде, компонент и цепочка владельцев, текст и селектор — чтобы по
// пожеланию найти код без догадок. Место в коде берётся из атрибута `data-wish-source`, который плагин
// дописывает к JSX; в React 18 — ещё и из `_debugSource` у fiber (там есть и места вставки компонентов).
import type { ClientConfig, ElementInfo } from '../types';

const SOURCE_ATTR = 'data-wish-source';
const MAX_SOURCES = 6;

interface DebugSource {
  fileName: string;
  lineNumber: number;
  columnNumber?: number;
}

interface Fiber {
  type: unknown;
  return: Fiber | null;
  _debugOwner?: Fiber | null;
  _debugSource?: DebugSource | null;
}

let config: Pick<ClientConfig, 'root' | 'srcDir'> = { root: '', srcDir: 'src' };

export function configureInspect(next: Pick<ClientConfig, 'root' | 'srcDir'>) {
  config = next;
}

function fiberOf(el: Element): Fiber | null {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
  return key ? ((el as unknown as Record<string, Fiber>)[key] ?? null) : null;
}

/** Имя компонента по типу fiber: функция, класс, memo, forwardRef. */
function componentName(type: unknown): string | null {
  if (typeof type === 'function') {
    const fn = type as { displayName?: string; name?: string };
    return fn.displayName || fn.name || null;
  }
  if (type && typeof type === 'object') {
    const obj = type as { displayName?: string; render?: unknown; type?: unknown };
    return obj.displayName || componentName(obj.render) || componentName(obj.type);
  }
  return null;
}

/** Путь от корня проекта, если файл в папке исходников; библиотеки — не наши. */
function projectPath(source: DebugSource | null | undefined): string | null {
  if (!source?.fileName) return null;
  let path = source.fileName.replace(/\\/g, '/');
  if (path.includes('/node_modules/')) return null;
  if (config.root && path.toLowerCase().startsWith(`${config.root.toLowerCase()}/`)) {
    path = path.slice(config.root.length + 1);
  }
  const src = config.srcDir;
  if (src && src !== '.' && !path.startsWith(`${src}/`)) return null;
  return `${path}:${source.lineNumber}${source.columnNumber ? `:${source.columnNumber}` : ''}`;
}

/** Ближайшее место в исходниках по fiber (React 18): элемент мог отрисовать библиотека. */
function nearestFiberSource(fiber: Fiber | null): { source: string; owner: Fiber | null } | null {
  for (let f = fiber; f; f = f.return) {
    const source = projectPath(f._debugSource);
    if (source) return { source, owner: f._debugOwner ?? null };
  }
  return null;
}

function ownerChain(start: Fiber | null): ElementInfo['owners'] {
  const chain: ElementInfo['owners'] = [];
  for (let f = start; f && chain.length < 8; f = f._debugOwner ?? null) {
    const component = componentName(f.type);
    if (component && chain[chain.length - 1]?.component !== component) {
      chain.push({ component, usedAt: projectPath(f._debugSource) });
    }
  }
  return chain;
}

/** Места JSX самого элемента и его предков по DOM, без повторов. */
function domSources(el: Element): string[] {
  const list: string[] = [];
  for (let node: Element | null = el; node && list.length < MAX_SOURCES; node = node.parentElement) {
    const source = node.getAttribute(SOURCE_ATTR);
    if (source && !list.includes(source)) list.push(source);
  }
  return list;
}

function cssSelector(el: Element): string {
  const parts: string[] = [];
  for (let node: Element | null = el; node && node !== document.body && parts.length < 5; ) {
    if (node.id) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const tag = node.tagName.toLowerCase();
    const parent: Element | null = node.parentElement;
    const current = node;
    const same = parent ? [...parent.children].filter((c) => c.tagName === current.tagName) : [];
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return parts.join(' > ');
}

function visibleText(el: Element): string {
  const text = (el instanceof HTMLElement ? el.innerText : el.textContent) ?? '';
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
}

export function inspectElement(el: Element): ElementInfo {
  const fiber = fiberOf(el);
  const found = nearestFiberSource(fiber);
  const owner = found?.owner ?? fiber?._debugOwner ?? null;
  const sources = domSources(el);
  const rect = el.getBoundingClientRect();
  return {
    component: componentName(owner?.type),
    source: found?.source ?? sources[0] ?? null,
    sources,
    owners: ownerChain(owner),
    element: {
      tag: el.tagName.toLowerCase(),
      text: visibleText(el),
      classes: el.getAttribute('class') ?? '',
      selector: cssSelector(el),
      role: el.getAttribute('role'),
      ariaLabel: el.getAttribute('aria-label'),
      size: [Math.round(rect.width), Math.round(rect.height)],
    },
  };
}

/** Короткая подпись над рамкой: `UserCard · UserCard.tsx:42`. */
export function shortLabel(info: ElementInfo): string {
  const file = info.source?.split('/').pop()?.replace(/:\d+$/, '');
  return [info.component ?? info.element.tag, file].filter(Boolean).join(' · ');
}
