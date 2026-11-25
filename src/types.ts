// Общие типы плагина и инспектора: формат файла `.wishes/<id>.json`.

/** Что плагин передаёт инспектору в браузер. */
export interface ClientConfig {
  /** Маршрут dev-сервера для пожеланий. */
  route: string;
  /** Цвет рамки и обводки. */
  accent: string;
  /** Корень проекта (через `/`). */
  root: string;
  /** Папка исходников от корня (`src`). */
  srcDir: string;
}

export interface Owner {
  /** Имя компонента. */
  component: string;
  /** Где этот компонент вставлен в JSX: `src/…/File.tsx:42:7` (только React 18). */
  usedAt: string | null;
}

export interface ElementInfo {
  /** Компонент, который отрисовал элемент (React), иначе `null`. */
  component: string | null;
  /** Место JSX элемента: `src/…/File.tsx:42:7`. */
  source: string | null;
  /** Места JSX предков по DOM, от ближнего к дальнему, без повторов (до 6). */
  sources: string[];
  /** Компоненты выше по дереву React, от ближнего к дальнему. */
  owners: Owner[];
  element: {
    tag: string;
    text: string;
    classes: string;
    selector: string;
    role: string | null;
    ariaLabel: string | null;
    size: [number, number];
  };
}

/** Содержимое `.wishes/<id>.json`. */
export interface WishRecord extends ElementInfo {
  id: string;
  /** ISO-время записи. */
  createdAt: string;
  /** Текст пожелания. */
  text: string;
  /** Путь страницы с query и hash. */
  url: string;
  /** `document.title`. */
  title: string;
  /** `dark`, если у `<html>` есть класс `dark`, иначе `light`. */
  theme: 'light' | 'dark';
  /** Размер окна браузера. */
  viewport: [number, number];
  /** Имя PNG рядом (`<id>.png`) или `null`, если скриншот не снялся. */
  screenshot: string | null;
}
