import { realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

/** The first two rules stay in force even when an administrator clears the editable list. */
export const ALWAYS_HIDDEN = ['.env', '.env.*'];
export const DEFAULT_HIDDEN = [
  ...ALWAYS_HIDDEN, '*.env', '.envrc', '*.pem', '*.key', '*.p12', '*.pfx', '*.jks', '*.keystore', '*.ppk',
  'id_rsa*', 'id_ed25519*', 'id_ecdsa*', '*.ovpn', 'wg*.conf', '*.kdbx', '.vault_pass*', '.netrc',
  '.pgpass', '.my.cnf', '.npmrc', '.pypirc', '.htpasswd', '.git-credentials', 'auth.json', 'credentials',
  '*credentials*.json', 'service-account*.json', '*.secret', '*.secrets', '*.tfstate', '*.tfvars',
];

/** Basename or absolute path. Only * and ? within a name, ** for complete path segments. No negations. */
export function hiddenRules(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length > 512) return null;
  const rules = new Set(ALWAYS_HIDDEN);
  for (const line of input) {
    if (typeof line !== 'string') return null;
    const rule = line.trim();
    if (!rule || rule.startsWith('#')) continue;
    if (rule.length > 4096 || /[\x00-\x1f\\{}[\]]/.test(rule) || rule.startsWith('!') ||
        (rule.includes('/') && !rule.startsWith('/')) || rule.split('/').includes('..')) return null;
    if (!ALWAYS_HIDDEN.includes(rule.toLowerCase())) rules.add(rule);
  }
  return rules.size <= 512 ? [...rules] : null;
}

/** Resolve the literal prefix too, even for an absent file or a pattern under a symlinked folder. */
function canonicalRule(path: string): string {
  let prefix = path;
  while (/[?*]/.test(prefix)) prefix = dirname(prefix);
  for (;;) {
    try {
      return join(realpathSync.native(prefix), path.slice(prefix.length));
    } catch {
      if (prefix === '/') return path;
      prefix = dirname(prefix);
    }
  }
}

export class HiddenFiles {
  private readonly names: Bun.Glob[] = [];
  private readonly paths: Bun.Glob[] = [];

  constructor(readonly rules: readonly string[] = DEFAULT_HIDDEN) {
    for (const rule of rules) {
      if (!rule.startsWith('/')) {
        this.names.push(new Bun.Glob(rule.toLowerCase()));
        continue;
      }
      const path = resolve(rule);
      for (const p of new Set([path.toLowerCase(), canonicalRule(path).toLowerCase()])) {
        this.paths.push(new Bun.Glob(p), new Bun.Glob(join(p, '**')));
      }
    }
  }

  matches(abs: string): boolean {
    const name = basename(abs).toLowerCase();
    if (this.names.some(g => g.match(name))) return true;
    if (!this.paths.length) return false;
    const path = abs.toLowerCase();
    return this.paths.some(g => g.match(path));
  }
}
