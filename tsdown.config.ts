import { defineConfig } from 'tsdown';

export default defineConfig([
  // Плагин для Node: ESM и типы, зависимости — из package.json.
  {
    entry: { index: 'src/index.ts' },
    platform: 'node',
    format: 'esm',
    dts: true,
    clean: true,
  },
  // Инспектор для браузера: один файл со всеми зависимостями (modern-screenshot внутри). Плагин читает
  // его с диска и отдаёт как виртуальный модуль, поэтому в проекте ничего не нужно ставить и разрешать.
  {
    entry: { client: 'src/client/index.ts' },
    platform: 'browser',
    format: 'esm',
    target: 'es2020',
    dts: false,
    clean: false,
    deps: { onlyBundle: false, alwaysBundle: [/.*/] },
    outputOptions: { codeSplitting: false },
  },
]);
