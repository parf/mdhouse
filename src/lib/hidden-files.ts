import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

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

// A malformed hand edit must never remove a valid denial. No preference writes until repaired.
export const INVALID_HIDDEN = 'invalid hiddenFiles in prefs.json';
export function recoverHiddenRules(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > 512) return [...ALWAYS_HIDDEN, '*'];
  const valid = input.flatMap(line => hiddenRules([line]) ?? []);
  return [...new Set([...DEFAULT_HIDDEN, ...valid])];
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
  private readonly names: { rule: string; glob: Bun.Glob }[] = [];
  private readonly parents = new Map<string, string | null>();
  private readonly paths: { rule: string; glob: Bun.Glob }[] = [];

  constructor(readonly rules: readonly string[] = DEFAULT_HIDDEN) {
    for (const rule of rules) {
      if (!rule.startsWith('/')) {
        this.names.push({ rule, glob: new Bun.Glob(rule.toLowerCase()) });
        continue;
      }
      const path = resolve(rule);
      for (const p of new Set([path.toLowerCase(), canonicalRule(path).toLowerCase()])) {
        this.paths.push({ rule, glob: new Bun.Glob(p) }, { rule, glob: new Bun.Glob(join(p, '**')) });
      }
    }
  }

  matches(abs: string): boolean {
    return this.ruleFor(abs) !== null;
  }

  ruleFor(abs: string): string | null {
    const path = abs.toLowerCase();
    const slash = path.lastIndexOf('/');
    const direct = this.paths.find(g => g.glob.match(path)) ?? this.nameRule(path.slice(slash + 1));
    if (direct) return direct.rule;
    // A nested root must not reopen a blocked folder. Sibling files share this pure check.
    const parent = path.slice(0, slash);
    const cached = this.parents.get(parent);
    if (cached !== undefined) return cached;
    let blocked: string | null = null;
    for (const part of parent.split('/')) {
      if (!part) continue;
      blocked = this.nameRule(part)?.rule ?? null;
      if (blocked) break;
    }
    if (this.parents.size >= 2048) this.parents.clear();
    this.parents.set(parent, blocked);
    return blocked;
  }

  private nameRule(name: string) {
    return this.names.find(g => g.glob.match(name));
  }
}
