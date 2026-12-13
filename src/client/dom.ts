/** أدوات صغيرة للواجهة: بناء العناصر ونداء الـAPI. */

export type Child = Node | string | number | null | undefined | false;

type Props = Record<string, unknown> & {
  class?: string;
  dataset?: Record<string, string>;
};

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') {
        node.className = String(value);
      } else if (key === 'dataset') {
        for (const [dataKey, dataValue] of Object.entries(value as Record<string, string>)) {
          node.dataset[dataKey] = dataValue;
        }
      } else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
      } else if (key === 'value' && node instanceof HTMLInputElement) {
        node.value = String(value);
      } else if (key === 'checked' && node instanceof HTMLInputElement) {
        node.checked = Boolean(value);
      } else {
        node.setAttribute(key, String(value));
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    let message = `خطأ ${response.status}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* يبقى نص الحالة */
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function toast(message: string, kind: 'ok' | 'error' = 'ok'): void {
  const host = document.getElementById('toast');
  if (!host) return;
  host.textContent = message;
  host.className = `toast show ${kind}`;
  window.setTimeout(() => {
    host.className = 'toast';
  }, kind === 'error' ? 6000 : 3200);
}

/**
 * التاريخ بأرقام غربية دائمًا (قاعدة 12 في 01-الصوت-والنبرة.md)، وبالسنة كاملة.
 * كُتب يدويًا بدل toLocaleString لأن المتصفح يعطي أرقامًا عربية-هندية في ar-EG،
 * وتلك القاعدة تمنعها.
 */
const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

export function timeLabel(iso: string | null): string {
  if (!iso) return 'لم يُحفظ بعد';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const hours24 = date.getHours();
  const suffix = hours24 < 12 ? 'ص' : 'م';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${AR_MONTHS[date.getMonth()]} ${date.getFullYear()}، ${hours12}:${minutes} ${suffix}`;
}
