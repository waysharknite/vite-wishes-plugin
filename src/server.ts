// Приём пожеланий dev-сервером: GET — сколько их в папке, POST — записать новое (`<id>.json` + `<id>.png`).
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

const MAX_BODY = 20 * 1024 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Слишком большое пожелание'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Имя файла: местное время записи — файлы сортируются в порядке появления. */
export function makeId(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `T${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `${stamp}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function countWishes(dir: string): Promise<number> {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith('.json')).length;
  } catch {
    return 0;
  }
}

export interface HandlerOptions {
  /** Абсолютный путь к папке пожеланий. */
  dir: string;
  /** Как папка называется в логе (`.wishes`). */
  label: string;
  log: (message: string) => void;
}

export function createWishesHandler({ dir, label, log }: HandlerOptions) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const reply = (status: number, data: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(data));
    };
    try {
      if (req.method === 'GET') {
        reply(200, { count: await countWishes(dir) });
        return;
      }
      if (req.method !== 'POST') {
        reply(405, { error: 'Только GET и POST' });
        return;
      }
      const { screenshot, ...wish } = JSON.parse(await readBody(req)) as Record<string, unknown>;
      if (typeof wish.text !== 'string' || !wish.text.trim()) {
        reply(400, { error: 'Пустое пожелание' });
        return;
      }
      await mkdir(dir, { recursive: true });
      const id = makeId();
      const record: Record<string, unknown> = {
        id,
        createdAt: new Date().toISOString(),
        ...wish,
        screenshot: null,
      };
      const png = typeof screenshot === 'string' && screenshot.match(/^data:image\/png;base64,(.+)$/);
      if (png) {
        record.screenshot = `${id}.png`;
        await writeFile(join(dir, `${id}.png`), Buffer.from(png[1]!, 'base64'));
      }
      await writeFile(join(dir, `${id}.json`), JSON.stringify(record, null, 2) + '\n', 'utf8');
      log(`Пожелание записано: ${label}/${id}.json`);
      reply(201, { id, count: await countWishes(dir) });
    } catch (error) {
      reply(500, { error: error instanceof Error ? error.message : String(error) });
    }
  };
}
