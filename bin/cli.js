#!/usr/bin/env node
// npx @waysharknite-tools/vite-plugin-wishes skill [агент…|all] [--force] — кладёт скилл `backlog` в папку скиллов агента.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CMD = 'npx @waysharknite-tools/vite-plugin-wishes';

/** Агенты с поддержкой Agent Skills (SKILL.md): папка скиллов в проекте и как вызвать скилл. */
const AGENTS = {
  claude: { name: 'Claude Code', dir: '.claude/skills', run: '/backlog' },
  codex: { name: 'Codex', dir: '.agents/skills', run: '$backlog' },
  cursor: { name: 'Cursor', dir: '.cursor/skills', run: '/backlog' },
  copilot: { name: 'GitHub Copilot', dir: '.github/skills', run: '/backlog' },
  gemini: { name: 'Gemini CLI', dir: '.gemini/skills', run: '«разбери пожелания»' },
  opencode: { name: 'OpenCode', dir: '.opencode/skills', run: '«разбери пожелания»' },
  windsurf: { name: 'Windsurf', dir: '.windsurf/skills', run: '@backlog' },
};

const [command, ...rest] = process.argv.slice(2);
const force = rest.includes('--force');
const names = rest.filter((arg) => !arg.startsWith('-'));

function help() {
  const width = Math.max(...Object.keys(AGENTS).map((id) => id.length));
  const dirWidth = Math.max(...Object.values(AGENTS).map((a) => a.dir.length)) + '/backlog/'.length;
  return [
    'vite-plugin-wishes',
    '',
    'Команды:',
    '  skill [агент…|all] [--force]   скопировать скилл backlog в папку скиллов агента',
    '',
    'Агенты (по умолчанию claude):',
    ...Object.entries(AGENTS).map(([id, a]) => `  ${id.padEnd(width)}   ${`${a.dir}/backlog/`.padEnd(dirWidth)}   ${a.name}`),
    `  ${'all'.padEnd(width)}   все сразу`,
    '',
    `Пример: ${CMD} skill codex cursor`,
  ].join('\n');
}

if (command !== 'skill') {
  console.log(help());
  process.exit(command && command !== 'help' && command !== '--help' ? 1 : 0);
}

const unknown = names.filter((id) => id !== 'all' && !(id in AGENTS));
if (unknown.length) {
  console.error(`Неизвестный агент: ${unknown.join(', ')}.\n\n${help()}`);
  process.exit(1);
}

const ids = names.includes('all') ? Object.keys(AGENTS) : names.length ? [...new Set(names)] : ['claude'];
const source = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'backlog', 'SKILL.md');

let failed = false;
for (const id of ids) {
  const agent = AGENTS[id];
  const target = join(process.cwd(), agent.dir, 'backlog', 'SKILL.md');
  const shown = relative(process.cwd(), target);
  if (existsSync(target) && !force) {
    console.error(`${agent.name}: ${shown} уже есть. Перезаписать: ${CMD} skill ${id} --force`);
    failed = true;
    continue;
  }
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  console.log(`${agent.name}: скилл записан в ${shown}. Вызов: ${agent.run}.`);
}
process.exit(failed ? 1 : 0);
