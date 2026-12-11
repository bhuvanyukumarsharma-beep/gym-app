// npm run check:secrets: fails if the repo (every file git would commit) or the built dist/ contains a Gemini API key,
// a string shaped like a Google API key, or the actual values of GEMINI_API_KEY / COACH_PASSCODE when they are known here
// (from the environment, or from a local, git-ignored .env file used with `netlify dev`). It never prints a secret.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Google API keys: "AIza" and 35 more characters. Newer key types may look different, which is why real values are checked too. */
export const GOOGLE_KEY = /AIza[0-9A-Za-z_-]{35}/;
const SECRET_NAMES = ['GEMINI_API_KEY', 'COACH_PASSCODE'] as const;
const MIN_SECRET_LENGTH = 6;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** KEY=value lines of a .env file (quotes removed). */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/** What is wrong with one file's text: a key-shaped string, or one of the known secret values (by name, never by value). */
export function findSecrets(text: string, values: Readonly<Record<string, string>>): string[] {
  const found: string[] = [];
  if (GOOGLE_KEY.test(text)) found.push('a Google API key (AIza…)');
  for (const [name, value] of Object.entries(values)) {
    if (value.length >= MIN_SECRET_LENGTH && text.includes(value)) found.push(`the value of ${name}`);
  }
  return found;
}

function knownValues(root: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const file of ['.env', '.env.local', '.env.development', '.env.production']) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    const env = parseEnv(readFileSync(path, 'utf8'));
    for (const name of SECRET_NAMES) if (env[name]) values[name] = env[name];
  }
  for (const name of SECRET_NAMES) {
    const v = process.env[name];
    if (v) values[name] = v;
  }
  return values;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
}

function repoFiles(root: string): string[] {
  // Tracked files and new files git would add; ignored files (node_modules, .env, .netlify) are left out on purpose.
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' });
  return out.split('\0').filter(Boolean).map((f) => join(root, f)).filter((f) => existsSync(f));
}

function main() {
  const root = process.cwd();
  const values = knownValues(root);
  const files = [...new Set([...repoFiles(root), ...walk(join(root, 'dist'))])];
  const problems: string[] = [];
  for (const file of files) {
    if (statSync(file).size > MAX_FILE_BYTES) continue;
    // The env files are git-ignored and never scanned; .env.example only lists names with empty values.
    const text = readFileSync(file, 'latin1');
    for (const what of findSecrets(text, values)) problems.push(`${relative(root, file)}: contains ${what}`);
  }
  const distNote = existsSync(join(root, 'dist')) ? 'and dist/' : '(dist/ not built yet: run npm run build first to check it)';
  if (problems.length > 0) {
    console.error(`check:secrets FAILED. Remove these, and rotate any real key that was committed:\n${problems.map((p) => `  ${p}`).join('\n')}`);
    process.exit(1);
  }
  const checked = Object.keys(values);
  console.log(`check:secrets: ${files.length} files in the repo ${distNote} are clean.${checked.length ? ` Also checked the values of ${checked.join(' and ')}.` : ''}`);
}

if (process.argv[1] && /check-secrets\.ts$/.test(process.argv[1])) main();
