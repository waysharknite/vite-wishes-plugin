// Скриншот к пожеланию: выбранный элемент с окружением (предок не меньше MIN_W×MIN_H),
// сам элемент обведён. Не получилось снять — пожелание сохраняется без картинки.

const MIN_W = 480;
const MIN_H = 240;

function isScroller(el: Element): boolean {
  const { overflowY, overflowX } = getComputedStyle(el);
  return /(auto|scroll)/.test(overflowY + overflowX);
}

/** Предок для контекста: растём, пока элемент мелкий, но не выше прокручиваемой панели. */
function contextRoot(el: Element): Element {
  let root = el;
  for (let parent = el.parentElement; parent && parent !== document.body;) {
    const rect = root.getBoundingClientRect();
    if (rect.width >= MIN_W && rect.height >= MIN_H) break;
    if (isScroller(parent)) break;
    root = parent;
    parent = parent.parentElement;
  }
  return root;
}

export async function captureElement(
  el: Element,
  exclude: Element,
  stroke: string,
): Promise<string | null> {
  try {
    const { domToCanvas } = await import('modern-screenshot');
    const root = contextRoot(el);
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = await domToCanvas(root, {
      scale,
      filter: (node) => node !== exclude,
      timeout: 8000,
    });
    if (root !== el) {
      const outer = root.getBoundingClientRect();
      const inner = el.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2 * scale;
        ctx.strokeRect(
          (inner.left - outer.left) * scale - scale,
          (inner.top - outer.top) * scale - scale,
          inner.width * scale + 2 * scale,
          inner.height * scale + 2 * scale,
        );
      }
    }
    return canvas.toDataURL('image/png');
  } catch (error) {
    console.warn('[пожелания] скриншот не снят', error);
    return null;
  }
}
