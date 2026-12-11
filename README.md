# @waysharknite-tools/vite-plugin-wishes

Пожелания к интерфейсу прямо со страницы — для AI-агента.

В dev-режиме Vite нажимаете **Ctrl+I**, кликаете по элементу страницы и пишете, что в нём изменить.
Плагин сохраняет пожелание в папку проекта `.wishes/` вместе с местом в коде (`src/Card.tsx:42:7`),
компонентом, текстом и селектором элемента и скриншотом. Потом агент (Claude Code, Codex, Cursor и
другие — со скиллом `backlog`) читает папку, правит код и удаляет выполненное.

- Только `vite dev`: в production-сборку не попадает ничего.
- Место в коде для любого JSX: проверено на React 18 и 19, подходит Preact и Solid. В остальных
  фреймворках сохраняются только данные DOM и скриншот.
- Ничего не нужно подключать в коде приложения: инспектор встраивается в `index.html` сам.
- Оверлей в Shadow DOM: стили страницы на него не действуют, а его стили — на страницу.

## Установка

```bash
npm install -D @waysharknite-tools/vite-plugin-wishes
```

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import wishes from '@waysharknite-tools/vite-plugin-wishes';

export default defineConfig({
  plugins: [wishes(), react()],
});
```

Ставьте `wishes()` **перед** плагином фреймворка: он дописывает атрибут в исходный JSX, до того как
JSX превратится в вызовы функций.

Добавьте папку пожеланий в `.gitignore`:

```gitignore
.wishes/
```

## Как пользоваться

| Клавиши                     | Что делает                                    |
| --------------------------- | --------------------------------------------- |
| `Ctrl+I`                    | включить и выключить выбор элемента           |
| клик или `Enter`            | выбрать элемент под рамкой и открыть окно     |
| `[` / `]` или `Alt`+колесо  | подняться к родителю / вернуться вниз         |
| `Ctrl+Enter`                | сохранить пожелание                           |
| `Esc`                       | закрыть окно, ещё раз — выйти из режима       |

Пока режим включён, клики по странице не доходят до приложения: кнопки не нажимаются, ссылки не
открываются. В полях ввода `Ctrl+I` не перехватывается.

## Опции

```ts
wishes({
  dir: '.wishes',
  srcDir: 'src',
  accent: '#126df7',
  inject: true,
});
```

| Опция    | По умолчанию | Описание                                                                                                                                          |
| -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dir`    | `'.wishes'`  | Папка для пожеланий, от корня проекта (или абсолютный путь).                                                                                     |
| `srcDir` | `'src'`      | Папка исходников. Только её `.jsx`/`.tsx` получают атрибут с местом в коде, и только её файлы считаются «своими» при поиске места. `'.'` — весь проект. |
| `accent` | `'#126df7'`  | Цвет рамки, подписи и обводки на скриншоте.                                                                                                       |
| `inject` | `true`       | Встраивать инспектор в `index.html`. Выключите, если HTML отдаёт не Vite (SSR), — см. ниже.                                                       |

### Без index.html (SSR)

```ts
wishes({ inject: false });
```

```ts
// точка входа клиента
if (import.meta.env.DEV) import('virtual:wishes-client');
```

Для TypeScript добавьте `"types": ["@waysharknite-tools/vite-plugin-wishes/client"]` в `compilerOptions` tsconfig.

## Что лежит в папке

На каждое пожелание два файла; `id` начинается с местного времени записи, поэтому порядок файлов —
порядок пожеланий.

`.wishes/2026-11-25T16-43-09-gjpb.json`:

```json
{
  "id": "2026-11-25T16-43-09-gjpb",
  "createdAt": "2026-11-25T12:43:09.554Z",
  "component": "Card",
  "source": "src/Card.jsx:5:7",
  "sources": ["src/Card.jsx:5:7", "src/Card.jsx:3:5"],
  "owners": [{ "component": "Card", "usedAt": null }],
  "element": {
    "tag": "button",
    "text": "Купить",
    "classes": "",
    "selector": "#buy",
    "role": null,
    "ariaLabel": null,
    "size": [58, 21]
  },
  "text": "Сделать кнопку крупнее",
  "url": "/",
  "title": "Демо",
  "theme": "light",
  "viewport": [1280, 720],
  "screenshot": "2026-11-25T16-43-09-gjpb.png"
}
```

| Поле        | Что это                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `text`      | Само пожелание.                                                                                               |
| `source`    | Место JSX выбранного элемента: `файл:строка:столбец` от корня проекта.                                        |
| `sources`   | Места JSX самого элемента и его предков по DOM, от ближнего к дальнему (до 6), — контекст вокруг.              |
| `component` | Компонент React, который отрисовал элемент.                                                                   |
| `owners`    | Компоненты выше по дереву React. `usedAt` — где компонент вставлен в JSX (только React 18, в 19 — `null`).    |
| `element`   | Тег, видимый текст (до 160 символов), классы, CSS-селектор, `role`, `aria-label`, размер.                    |
| `url`       | Путь страницы с query и hash.                                                                                 |
| `theme`     | `dark`, если у `<html>` есть класс `dark`, иначе `light`.                                                     |
| `screenshot`| Имя PNG рядом или `null`, если снять не удалось.                                                              |

`.wishes/<id>.png` — элемент с окружением (предок не меньше 480×240, но не шире прокручиваемой
области), сам элемент обведён цветом `accent`.

Типы записи экспортируются: `import type { WishRecord } from '@waysharknite-tools/vite-plugin-wishes'`.

## Скилл для AI-агента

Скилл `backlog` написан в формате [Agent Skills](https://agentskills.io) (`SKILL.md`) и подходит
всем агентам, которые этот формат понимают. Команда установки кладёт его в папку скиллов нужного
агента в корне проекта:

| Агент          | Команда установки                                            | Куда кладёт                         | Как вызвать                |
| -------------- | ------------------------------------------------------------ | ----------------------------------- | -------------------------- |
| Claude Code    | `npx @waysharknite-tools/vite-plugin-wishes skill claude`    | `.claude/skills/backlog/SKILL.md`   | `/backlog`                 |
| Codex          | `npx @waysharknite-tools/vite-plugin-wishes skill codex`     | `.agents/skills/backlog/SKILL.md`   | `$backlog`                 |
| Cursor         | `npx @waysharknite-tools/vite-plugin-wishes skill cursor`    | `.cursor/skills/backlog/SKILL.md`   | `/backlog`                 |
| GitHub Copilot | `npx @waysharknite-tools/vite-plugin-wishes skill copilot`   | `.github/skills/backlog/SKILL.md`   | `/backlog`                 |
| Gemini CLI     | `npx @waysharknite-tools/vite-plugin-wishes skill gemini`    | `.gemini/skills/backlog/SKILL.md`   | «разбери пожелания»        |
| OpenCode       | `npx @waysharknite-tools/vite-plugin-wishes skill opencode`  | `.opencode/skills/backlog/SKILL.md` | «разбери пожелания»        |
| Windsurf       | `npx @waysharknite-tools/vite-plugin-wishes skill windsurf`  | `.windsurf/skills/backlog/SKILL.md` | `@backlog`                 |

- Без имени агента (`… skill`) ставится для Claude Code.
- Можно сразу несколько: `… skill codex cursor`, или все: `… skill all`.
- Файл уже есть — команда его не трогает; перезаписать: добавьте `--force`.
- Папку `.agents/skills/` кроме Codex читают и Cursor, Gemini CLI, OpenCode, а `.claude/skills/` —
  Cursor и OpenCode: одной установки часто хватает на несколько агентов.

После вызова агент читает все пожелания со скриншотами, находит код, показывает план, выполняет
ясные пункты, проверяет проект и удаляет выполненные файлы. Спорное и неясное остаётся в папке с
вопросом к вам.

Агенту без поддержки скиллов достаточно сказать: «прочитай `.wishes/*.json` и PNG рядом, выполни
пожелания, удали выполненные».

## Как это устроено

- **Место в коде.** На этапе `transform` (`enforce: 'pre'`) плагин разбирает `.jsx`/`.tsx` из
  `srcDir` парсером [oxc](https://oxc.rs) и дописывает к HTML-тегам (`<div>`, `<button>`, но не к
  компонентам) атрибут `data-wish-source="src/Card.tsx:5:7"`. Source map сохраняется. В React 18
  дополнительно читается `_debugSource` у fiber — оттуда `owners[].usedAt`.
- **Инспектор** — виртуальный модуль `virtual:wishes-client`, который плагин встраивает в
  `index.html`. Он собран в один файл вместе с
  [modern-screenshot](https://github.com/qq15725/modern-screenshot), поэтому в проект ничего не
  ставится и `server.fs.allow` настраивать не нужно.
- **Сервер.** Маршрут `/__wishes` dev-сервера: `GET` — сколько пожеланий в папке, `POST` — записать
  новое (до 20 МБ вместе со скриншотом).

## Ограничения

- Горячая клавиша — `Ctrl+I` (на macOS тоже `Ctrl`, не `Cmd`).
- Интерфейс инспектора — на русском.
- Vue, Svelte и Angular не используют JSX: там нет `source`, остальные данные и скриншот есть.
- Скриншот снимается из DOM: картинки с других доменов без CORS и `<canvas>` с WebGL могут выйти
  пустыми.

## Разработка

```bash
npm install
npm run typecheck
npm test          # собирает dist/ и гоняет тесты, в том числе на настоящем dev-сервере Vite
npm run build
```

Публикация: `npm publish` (перед ней `prepublishOnly` проверяет типы, собирает и тестирует).

## Лицензия

MIT
