// Инспектор пожеланий в браузере (подключает плагин, только `vite dev`): Ctrl+I включает выбор
// элемента, клик открывает окно, пожелание уходит dev-серверу и ложится в папку пожеланий.
import type { ClientConfig } from '../types';
import { configureApi, countWishes, saveWish } from './api';
import { configureInspect, inspectElement, shortLabel } from './inspect';
import { Overlay } from './overlay';
import { captureElement } from './screenshot';

type Mode = 'off' | 'pick' | 'dialog';

const STARTED = '__wishesInspector';

export function start(config: ClientConfig) {
  const global = window as unknown as Record<string, boolean>;
  if (global[STARTED]) return;
  global[STARTED] = true;

  configureApi(config.route);
  configureInspect(config);

  const controller = new AbortController();
  const overlay = new Overlay(config.accent, controller.signal);
  const cursorStyle = document.createElement('style');
  cursorStyle.textContent = '* { cursor: crosshair !important; }';

  let mode: Mode = 'off';
  /** Элемент под указателем и выбранный уровень (после `[` — его предок). */
  let hovered: Element | null = null;
  let current: Element | null = null;
  /** Пройденные вверх уровни — чтобы `]` вернулся вниз. */
  let below: Element[] = [];

  function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
  }

  function render() {
    if (mode === 'off' || !current?.isConnected) {
      overlay.highlight(null, '');
      return;
    }
    overlay.highlight(current, shortLabel(inspectElement(current)));
  }

  async function enable() {
    mode = 'pick';
    overlay.mount();
    document.head.append(cursorStyle);
    overlay.showBar(0);
    overlay.showBar(await countWishes());
  }

  function disable() {
    mode = 'off';
    hovered = current = null;
    below = [];
    overlay.closeDialog();
    overlay.hideBar();
    cursorStyle.remove();
    render();
  }

  function goUp() {
    const parent = current?.parentElement;
    if (!current || !parent || parent === document.body) return;
    below.push(current);
    current = parent;
    render();
  }

  function goDown() {
    const child = below.pop();
    if (!child) return;
    current = child;
    render();
  }

  function backToPick() {
    overlay.closeDialog();
    mode = 'pick';
    if (!cursorStyle.isConnected) document.head.append(cursorStyle);
    render();
  }

  function select() {
    const target = current;
    if (!target?.isConnected) return;
    mode = 'dialog';
    cursorStyle.remove();
    const info = inspectElement(target);
    const shot = captureElement(target, overlay.host, config.accent);
    const chain = info.owners
      .slice(1, 4)
      .map((o) => o.component)
      .join(' ← ');
    overlay.openDialog(
      target,
      shortLabel(info),
      [info.source, chain && `в ${chain}`].filter(Boolean).join(' · '),
      {
        onCancel: backToPick,
        onSubmit: async (text) => {
          const count = await saveWish({
            ...info,
            text,
            url: location.pathname + location.search + location.hash,
            title: document.title,
            theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
            viewport: [window.innerWidth, window.innerHeight],
            screenshot: await shot,
          });
          overlay.toast(`Пожелание записано · в папке: ${count}`);
          overlay.showBar(count);
          backToPick();
        },
      },
    );
  }

  const opts = { capture: true, signal: controller.signal };

  window.addEventListener(
    'keydown',
    (event) => {
      const toggle =
        event.code === 'KeyI' && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
      if (toggle && (mode !== 'off' || !isTyping(event.target) || overlay.owns(event))) {
        event.preventDefault();
        event.stopPropagation();
        if (mode === 'off') void enable();
        else disable();
        return;
      }
      if (mode === 'off') return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (mode === 'dialog') backToPick();
        else disable();
        return;
      }
      if (mode !== 'pick' || overlay.owns(event)) return;
      const actions: Record<string, () => void> = { '[': goUp, ']': goDown, Enter: select };
      const action = actions[event.key];
      if (action) {
        event.preventDefault();
        event.stopPropagation();
        action();
      }
    },
    opts,
  );

  window.addEventListener(
    'pointermove',
    (event) => {
      if (mode !== 'pick') return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!target || target === overlay.host || target === hovered) return;
      hovered = current = target;
      below = [];
      render();
    },
    { ...opts, passive: true },
  );

  window.addEventListener(
    'wheel',
    (event) => {
      if (mode !== 'pick' || !event.altKey) return;
      event.preventDefault();
      if (event.deltaY < 0) goUp();
      else goDown();
    },
    { ...opts, passive: false },
  );

  // В режиме выбора страница нажатий не получает: клик выбирает элемент, а не жмёт кнопку.
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick']) {
    window.addEventListener(
      type,
      (event) => {
        if (mode === 'off' || overlay.owns(event)) return;
        event.preventDefault();
        event.stopPropagation();
        if (type === 'click' && mode === 'pick') select();
      },
      opts,
    );
  }

  for (const type of ['scroll', 'resize']) {
    window.addEventListener(
      type,
      () => {
        if (mode !== 'off') render();
      },
      { ...opts, passive: true },
    );
  }

  // HMR: новая версия модуля — старые слушатели и оверлей убираем.
  import.meta.hot?.dispose(() => {
    controller.abort();
    overlay.host.remove();
    cursorStyle.remove();
    global[STARTED] = false;
  });
}
