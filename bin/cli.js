#!/usr/bin/env node
// npx @waysharknite-tools/vite-plugin-wishes skill [--force] — кладёт скилл `/backlog` для Claude Code в `.claude/skills/backlog/`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const [command, ...flags] = process.argv.slice(2);
const force = flags.includes('--force');

if (command !== 'skill') {
  console.log(
    [
      'vite-plugin-wishes',
      '',
      'Команды:',
      '  skill [--force]   скопировать скилл /backlog для Claude Code в .claude/skills/backlog/',
    ].join('\n'),
  );
  process.exit(command && command !== 'help' && command !== '--help' ? 1 : 0);
}

const source = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'backlog', 'SKILL.md');
const target = join(process.cwd(), '.claude', 'skills', 'backlog', 'SKILL.md');
const shown = relative(process.cwd(), target);

if (existsSync(target) && !force) {
  console.error(`${shown} уже есть. Перезаписать: npx @waysharknite-tools/vite-plugin-wishes skill --force`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log(`Скилл записан: ${shown}. В Claude Code вызывайте /backlog.`);
