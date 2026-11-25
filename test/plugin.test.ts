// Плагин на настоящем dev-сервере Vite: подключение инспектора, атрибуты в JSX, приём пожеланий.
// Нужна собранная версия (`dist/`) — `npm test` собирает её перед запуском.
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import wishes from '../dist/index.mjs';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let dir: string;
let server: ViteDevServer;
let url: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'wishes-'));
  await mkdir(join(dir, 'app'));
  await writeFile(join(dir, 'index.html'), '<!doctype html><html><body><div id="root"></div><script type="module" src="/app/main.tsx"></script></body></html>');
  await writeFile(join(dir, 'app', 'main.tsx'), 'export const A = () => <main>привет</main>;\n');
  server = await createServer({
    root: dir,
    configFile: false,
    logLevel: 'silent',
    server: { port: 0 },
    plugins: [wishes({ dir: 'notes', srcDir: 'app', accent: '#ff6400' })],
  });
  await server.listen();
  const address = server.httpServer!.address();
  url = `http://localhost:${typeof address === 'object' && address ? address.port : 0}`;
});

afterAll(async () => {
  await server?.close();
  await rm(dir, { recursive: true, force: true });
});

describe('vite-plugin-wishes', () => {
  it('подключает инспектор в index.html', async () => {
    const html = await (await fetch(`${url}/`)).text();
    expect(html).toContain('<script type="module" src="/@id/__x00__virtual:wishes-client"></script>');
  });

  it('отдаёт инспектор с настройками', async () => {
    const code = await (await fetch(`${url}/@id/__x00__virtual:wishes-client`)).text();
    expect(code).toContain('"accent":"#ff6400"');
    expect(code).toContain('"srcDir":"app"');
    expect(code).not.toMatch(/from\s+["']modern-screenshot["']/);
  });

  it('дописывает место в JSX файлов из srcDir', async () => {
    const code = await (await fetch(`${url}/app/main.tsx`)).text();
    expect(code).toContain('app/main.tsx:1:24');
  });

  it('записывает пожелание и скриншот в папку', async () => {
    const empty = (await (await fetch(`${url}/__wishes`)).json()) as { count: number };
    expect(empty.count).toBe(0);

    const res = await fetch(`${url}/__wishes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Крупнее', url: '/', screenshot: PNG }),
    });
    expect(res.status).toBe(201);
    const { id, count } = (await res.json()) as { id: string; count: number };
    expect(count).toBe(1);

    const files = (await readdir(join(dir, 'notes'))).sort();
    expect(files).toEqual([`${id}.json`, `${id}.png`]);
    const record = JSON.parse(await readFile(join(dir, 'notes', `${id}.json`), 'utf8'));
    expect(record).toMatchObject({ id, text: 'Крупнее', url: '/', screenshot: `${id}.png` });
  });

  it('не принимает пустое пожелание и чужие методы', async () => {
    const empty = await fetch(`${url}/__wishes`, { method: 'POST', body: JSON.stringify({ text: ' ' }) });
    expect(empty.status).toBe(400);
    const put = await fetch(`${url}/__wishes`, { method: 'PUT' });
    expect(put.status).toBe(405);
  });
});
