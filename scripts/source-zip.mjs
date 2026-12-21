// Package one committed revision. No filesystem globbing or local environment files.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) =>
  execFileSync('git', args, {
    cwd,
    windowsHide: true,
    maxBuffer: 128 * 1024 * 1024,
  });
const check = (condition, reason) => {
  if (!condition) throw new Error(reason);
};
const commit = git('rev-parse', '--verify', 'HEAD^{commit}').toString().trim();
check(
  !git('status', '--porcelain=v1', '--untracked-files=normal').length,
  'Є незбережені в Git зміни. Для архіву потрібна чиста робоча копія.',
);
const rootFiles = [
  '.env.example',
  '.gitattributes',
  '.github/workflows/ci.yml',
  '.gitignore',
  '.prettierignore',
  '.prettierrc',
  'AGENTS.md',
  'README.md',
  'render.yaml',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
];
const paths = [...rootFiles, 'apps', 'packages', 'scripts', 'tests', 'docs'];
const entries = git('ls-tree', '-rz', commit, '--', ...paths)
  .toString()
  .split('\0')
  .filter(Boolean);
const files = new Set();
for (const entry of entries) {
  const [meta, name] = entry.split('\t');
  check(
    name && /^100(644|755) blob /.test(meta),
    'В архіві дозволено лише звичайні файли.',
  );
  check(
    name === '.env.example' ||
      !/(?:^|\/)(?:\.env(?:\.|$)|\.npmrc$|\.pgpass$|node_modules\/|dist\/|\.git\/)|\.(?:key|pfx|pem|p12|dump|backup|conf|log|sql\.gz|sqlite3?)$/i.test(
        name,
      ),
    'У складі релізу є локальна конфігурація або службовий файл.',
  );
  files.add(name);
}
for (const file of [
  ...rootFiles,
  'apps/client/package.json',
  'apps/server/package.json',
  'apps/client/src/prototype/zhytomyr.bin',
  'apps/client/src/prototype/zhytomyr.json',
  ...Array.from(
    { length: 19 },
    (_, i) =>
      'apps/server/migrations/' + String(i + 1).padStart(3, '0') + '.sql',
  ),
  'packages/contracts/package.json',
  'scripts/serve.mjs',
  'docs/fynway/LIVE.md',
])
  check(files.has(file), 'Відсутній файл: ' + file);

const name = 'Fynway-' + commit.slice(0, 12) + '-source.zip';
const archive = git(
  'archive',
  '--format=zip',
  '--prefix=Fynway/',
  commit,
  '--',
  ...paths,
);
const digest = createHash('sha256').update(archive).digest('hex');
const target = join(cwd, 'dist');
mkdirSync(target, { recursive: true });
function save(file, data) {
  const path = join(target, file);
  if (existsSync(path)) {
    check(
      readFileSync(path).equals(data),
      'Файл уже існує з іншим вмістом: ' + file,
    );
  } else {
    writeFileSync(path, data, { flag: 'wx' });
  }
}
save(name, archive);
save(name + '.sha256', Buffer.from(digest + '  ' + name + '\n'));
console.log('dist/' + name, commit, digest);
