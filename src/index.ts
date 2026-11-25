// vite-plugin-wishes: инспектор пожеланий к интерфейсу в dev-режиме.
// Сочетанием Ctrl+I выбираете элемент страницы и пишете, что изменить; пожелание с местом в коде
// и скриншотом ложится в `.wishes/` — оттуда его забирает AI-агент (скилл `/backlog` для Claude Code).
// Плагин работает только в `vite dev` (`apply: 'serve'`): в production-сборку не попадает ничего.
import { readFileSync } from 'node:fs';
import { isAbsolute, posix, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { createWishesHandler } from './server';
import { annotateJsx } from './source';
import type { ClientConfig } from './types';

export type { ClientConfig, ElementInfo, Owner, WishRecord } from './types';
export { SOURCE_ATTR } from './source';

export interface WishesOptions {
  /** Папка для пожеланий, от корня проекта. По умолчанию `.wishes`. */
  dir?: string;
  /**
   * Папка исходников, от корня проекта. В ней JSX получает `data-wish-source`, и только её файлы
   * считаются «нашими», когда ищется место в коде. По умолчанию `src`.
   */
  srcDir?: string;
  /** Цвет рамки, подписи и обводки на скриншоте. По умолчанию `#126df7`. */
  accent?: string;
  /**
   * Подключать инспектор в `index.html` автоматически. Выключите, если HTML отдаёт не Vite (SSR), —
   * и подключите сами: `if (import.meta.env.DEV) import('virtual:wishes-client')`.
   */
  inject?: boolean;
}

const ROUTE = '/__wishes';
const VIRTUAL_ID = 'virtual:wishes-client';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const JSX_FILE = /\.[jt]sx$/;

const toPosix = (path: string) => path.replace(/\\/g, '/');

export default function wishes(options: WishesOptions = {}): Plugin {
  const dirOption = options.dir ?? '.wishes';
  const srcOption = toPosix(options.srcDir ?? 'src').replace(/^\.\/|\/$/g, '');
  const accent = options.accent ?? '#126df7';
  const inject = options.inject ?? true;

  let root = '';
  let srcRoot = '';
  let base = '/';
  let clientCode: string | null = null;

  return {
    name: 'vite-plugin-wishes',
    apply: 'serve',
    // До JSX-трансформации фреймворка: атрибут дописывается в исходный JSX.
    enforce: 'pre',

    configResolved(config) {
      root = toPosix(config.root);
      srcRoot = posix.join(root, srcOption);
      base = config.base || '/';
    },

    configureServer(server) {
      const dir = isAbsolute(dirOption) ? dirOption : resolve(server.config.root, dirOption);
      server.middlewares.use(
        ROUTE,
        createWishesHandler({
          dir,
          label: dirOption,
          log: (message) => server.config.logger.info(message, { timestamp: true }),
        }),
      );
    },

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },

    load(id) {
      if (id !== RESOLVED_ID) return null;
      clientCode ??= readFileSync(new URL('./client.js', import.meta.url), 'utf8');
      const config: ClientConfig = { route: ROUTE, accent, root, srcDir: srcOption };
      return `${clientCode}\nstart(${JSON.stringify(config)});\n`;
    },

    transform(code, id) {
      if (id.includes('?') || !JSX_FILE.test(id)) return null;
      const file = toPosix(id);
      if (!file.startsWith(`${srcRoot}/`) || file.includes('/node_modules/')) return null;
      return annotateJsx(code, file, posix.relative(root, file));
    },

    transformIndexHtml() {
      if (!inject) return;
      return [
        {
          tag: 'script',
          attrs: { type: 'module', src: `${base}@id/__x00__${VIRTUAL_ID}` },
          injectTo: 'body',
        },
      ];
    },
  };
}

export { wishes };
