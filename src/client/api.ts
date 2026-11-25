// Запросы к dev-серверу плагина: сохранить пожелание и узнать, сколько их в папке.
import type { ElementInfo } from '../types';

export interface Wish extends ElementInfo {
  text: string;
  url: string;
  title: string;
  theme: 'light' | 'dark';
  viewport: [number, number];
  screenshot: string | null;
}

let route = '/__wishes';

export function configureApi(next: string) {
  route = next;
}

export async function saveWish(wish: Wish): Promise<number> {
  const res = await fetch(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(wish),
  });
  const data = (await res.json().catch(() => ({}))) as { count?: number; error?: string };
  if (!res.ok) throw new Error(data.error ?? `Не сохранилось: ${res.status}`);
  return data.count ?? 0;
}

export async function countWishes(): Promise<number> {
  try {
    const res = await fetch(route);
    return ((await res.json()) as { count?: number }).count ?? 0;
  } catch {
    return 0;
  }
}
