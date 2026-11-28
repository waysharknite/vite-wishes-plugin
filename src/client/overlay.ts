// Оверлей инспектора в Shadow DOM: стили страницы на него не действуют, его — на страницу.
// Рамка над элементом, подпись, плашка режима, окно пожелания и короткое уведомление.

const css = (accent: string) => `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.box {
  position: fixed; pointer-events: none; z-index: 1;
  border: 2px solid ${accent}; background: color-mix(in srgb, ${accent} 8%, transparent); border-radius: 4px;
  transition: all 60ms ease-out;
}
.tag {
  position: fixed; pointer-events: none; z-index: 2; max-width: 60vw;
  padding: 3px 8px; border-radius: 4px; background: ${accent}; color: #fff;
  font-size: 12px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.bar {
  position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 3;
  padding: 8px 14px; border-radius: 999px; background: #111; color: #eee;
  font-size: 13px; line-height: 18px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  pointer-events: none; white-space: nowrap;
}
.bar b { color: #fff; font-weight: 600; }
.bar kbd, .hint kbd {
  font: inherit; padding: 0 5px; border-radius: 3px; background: rgba(255, 255, 255, 0.14);
}
.dialog {
  position: fixed; z-index: 4; width: 420px; padding: 14px; border-radius: 10px;
  background: #fff; color: #111; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
}
.title { font-size: 13px; font-weight: 600; margin: 0 0 2px; word-break: break-all; }
.source { font-size: 12px; color: #666; margin: 0 0 10px; word-break: break-all; }
textarea {
  display: block; width: 100%; min-height: 96px; resize: vertical; padding: 8px 10px;
  border: 1px solid #d0d0d0; border-radius: 6px; font-size: 14px; line-height: 20px; color: #111;
  background: #fff; outline: none;
}
textarea:focus { border-color: ${accent}; box-shadow: 0 0 0 3px color-mix(in srgb, ${accent} 20%, transparent); }
.row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.hint { flex: 1; font-size: 12px; color: #666; }
.hint kbd { background: #eee; }
button {
  font-size: 13px; padding: 6px 12px; border-radius: 6px; border: 0; cursor: pointer;
  background: transparent; color: #111;
}
button:hover { background: #f0f0f0; }
button.primary { background: #111; color: #fff; }
button.primary:hover { background: #333; }
button:disabled { opacity: 0.5; cursor: default; }
.error { font-size: 12px; color: #c62828; margin-top: 8px; }
.toast {
  position: fixed; right: 16px; bottom: 16px; z-index: 5; padding: 10px 14px; border-radius: 8px;
  background: #111; color: #fff; font-size: 13px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
}
`;

export interface DialogHandlers {
  onSubmit: (text: string) => Promise<void>;
  onCancel: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export class Overlay {
  readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly box = el('div', 'box');
  private readonly tag = el('div', 'tag');
  private readonly bar = el('div', 'bar');
  private dialog: HTMLElement | null = null;
  private toastTimer = 0;

  constructor(accent: string, signal: AbortSignal) {
    this.host = document.createElement('wishes-inspector');
    this.host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    this.root = this.host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = css(accent);
    this.root.append(style);
    // Модальные окна (Radix и т. п.) ловят фокус и нажатия снаружи: свои события оверлей им не отдаёт.
    for (const type of ['focusin', 'focusout', 'pointerdown', 'mousedown', 'keydown'] as const) {
      this.host.addEventListener(type, (event) => event.stopPropagation());
    }
    // Но `focusout` срабатывает на поле страницы, которое теряет фокус, а не на оверлее: ловушка
    // фокуса (Radix FocusScope, focus-trap и т. п.) видит, что фокус ушёл из окна (`relatedTarget` —
    // наш хост), и тут же возвращает его — в поле пожелания нельзя печатать. Гасим такие события
    // раньше всех, на window в фазе перехвата.
    for (const type of ['focusin', 'focusout'] as const) {
      window.addEventListener(
        type,
        (event) => {
          const to = type === 'focusin' ? event.target : event.relatedTarget;
          if (to instanceof Node && this.host.contains(to)) event.stopImmediatePropagation();
        },
        { capture: true, signal },
      );
    }
  }

  mount() {
    if (!this.host.isConnected) document.body.append(this.host);
  }

  /** Событие пришло из оверлея (окно пожелания), а не со страницы. */
  owns(event: Event): boolean {
    return event.composedPath().includes(this.host);
  }

  showBar(count: number) {
    this.bar.innerHTML =
      `<b>Пожелания</b> · клик — выбрать · <kbd>[</kbd> <kbd>]</kbd> или Alt+колесо — уровень · ` +
      `<kbd>Esc</kbd> — выход` +
      (count ? ` · в папке: ${count}` : '');
    this.root.append(this.bar);
  }

  hideBar() {
    this.bar.remove();
  }

  highlight(target: Element | null, label: string) {
    if (!target) {
      this.box.remove();
      this.tag.remove();
      return;
    }
    const r = target.getBoundingClientRect();
    Object.assign(this.box.style, {
      left: `${r.left - 2}px`,
      top: `${r.top - 2}px`,
      width: `${r.width + 4}px`,
      height: `${r.height + 4}px`,
    });
    this.tag.textContent = label;
    const above = r.top > 26;
    Object.assign(this.tag.style, {
      left: `${Math.max(4, r.left - 2)}px`,
      top: above ? `${r.top - 24}px` : `${r.bottom + 4}px`,
    });
    this.root.append(this.box, this.tag);
  }

  openDialog(target: Element, title: string, source: string, handlers: DialogHandlers) {
    this.closeDialog();
    const dialog = el('div', 'dialog');
    dialog.style.pointerEvents = 'auto';
    dialog.append(el('p', 'title', title), el('p', 'source', source || 'место в коде не найдено'));

    const textarea = el('textarea');
    textarea.placeholder = 'Что изменить?';
    const hint = el('span', 'hint');
    hint.innerHTML = '<kbd>Ctrl+Enter</kbd> — сохранить';
    const cancel = el('button', '', 'Отмена');
    const save = el('button', 'primary', 'Сохранить');
    const row = el('div', 'row');
    row.append(hint, cancel, save);
    const error = el('div', 'error');
    dialog.append(textarea, row);

    const submit = async () => {
      const text = textarea.value.trim();
      if (!text || save.disabled) return;
      save.disabled = true;
      error.remove();
      try {
        await handlers.onSubmit(text);
      } catch (e) {
        error.textContent = e instanceof Error ? e.message : String(e);
        dialog.append(error);
        save.disabled = false;
      }
    };
    save.addEventListener('click', () => void submit());
    cancel.addEventListener('click', handlers.onCancel);
    textarea.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void submit();
      }
      // Esc ловит инспектор на window раньше модальных окон страницы (`index.ts`), чтобы не закрыть их.
    });

    this.root.append(dialog);
    this.placeDialog(dialog, target.getBoundingClientRect());
    this.dialog = dialog;
    textarea.focus();
  }

  closeDialog() {
    this.dialog?.remove();
    this.dialog = null;
  }

  toast(text: string) {
    const node = el('div', 'toast', text);
    this.root.append(node);
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => node.remove(), 2200);
  }

  /** Под элементом, если помещается, иначе над ним; не вылезая за окно. */
  private placeDialog(dialog: HTMLElement, r: DOMRect) {
    const { offsetWidth: w, offsetHeight: h } = dialog;
    const gap = 8;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    let top = r.bottom + gap;
    if (top + h > window.innerHeight - 8) top = r.top - h - gap;
    if (top < 8) top = Math.max(8, (window.innerHeight - h) / 2);
    Object.assign(dialog.style, { left: `${left}px`, top: `${top}px` });
  }
}
