// @vitest-environment node
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import lock from '../../package-lock.json';
import manifest from '../../package.json';

const fromFrontend = createRequire(import.meta.url);
const fromEslint = createRequire(fromFrontend.resolve('eslint/package.json'));
const spawn = fromEslint('cross-spawn');

function lockedCopies(name) {
  return Object.entries(lock.packages)
    .filter(([path]) => path.endsWith(`/node_modules/${name}`) || path === `node_modules/${name}`)
    .map(([, entry]) => entry);
}

function atLeastStable7(version, minor, patch) {
  if (!/^7\.\d+\.\d+$/.test(version)) return false;
  const [, actualMinor, actualPatch] = version.split('.').map(Number);
  return actualMinor > minor || (actualMinor === minor && actualPatch >= patch);
}

describe('dependency security baseline', () => {
  it.each([['cross-spawn', 1, 2], ['react-router', 18, 7], ['react-router-dom', 18, 7]])(
    'keeps every locked %s copy at or above the selected stable 7.x baseline', (name, minor, patch) => {
      const copies = lockedCopies(name);
      expect(copies.length).toBeGreaterThan(0);
      for (const copy of copies) {
        expect(atLeastStable7(copy.version, minor, patch)).toBe(true);
        expect(copy.integrity).toMatch(/^sha512-/);
      }
    },
  );

  it('keeps the manifest and npm lockfile root in agreement', () => {
    expect(lock.packages[''].dependencies).toEqual(manifest.dependencies);
    expect(lock.packages[''].devDependencies).toEqual(manifest.devDependencies);
  });

  it('resolves ESLint 10 and its compatible React and TypeScript peers', () => {
    for (const [name, version] of Object.entries({
      eslint: '10.17.0',
      '@eslint/js': '10.0.1',
      '@typescript-eslint/eslint-plugin': '8.75.0',
      '@typescript-eslint/parser': '8.75.0',
      'eslint-plugin-react-hooks': '7.1.1',
      'eslint-plugin-react-refresh': '0.5.8',
    })) {
      expect(lock.packages[`node_modules/${name}`]?.version).toBe(version);
    }
  });

  it('removes the vulnerable legacy glob chain and resolves patched minimatch', () => {
    const copies = lockedCopies('minimatch');
    expect(copies.length).toBeGreaterThan(0);
    for (const copy of copies) {
      expect(copy.version).toMatch(/^\d+\.\d+\.\d+$/);
      const [major, minor, patch] = copy.version.split('.').map(Number);
      // Current advisories cover 7.x through 11.0.7; do not force
      // unrelated older major versions to change APIs. npm audit checks all.
      expect(major < 7 || major > 11 || (major === 11 && (minor > 0 || patch >= 12))).toBe(true);
      expect(copy.integrity).toMatch(/^sha512-/);
    }
    expect(lockedCopies('@eslint/eslintrc')).toHaveLength(0);
    for (const copy of lockedCopies('glob')) {
      const [major, minor, patch] = copy.version.split('.').map(Number);
      expect(/^\d+\.\d+\.\d+$/.test(copy.version) && (major > 14 || (major === 14 && (minor > 0 || patch >= 6)))).toBe(true);
    }
  });

  it('keeps React Router and its DOM wrapper on the same patch release', () => {
    const routers = lockedCopies('react-router');
    const wrappers = lockedCopies('react-router-dom');
    expect(new Set(routers.map(entry => entry.version)).size).toBe(1);
    for (const wrapper of wrappers) {
      expect(wrapper.version).toBe(routers[0].version);
      expect(wrapper.dependencies['react-router']).toBe(routers[0].version);
    }
  });

  it('passes literal arguments to a native executable without splitting or shell expansion', () => {
    const args = ['hello world', 'a "quoted" value', 'literal & punctuation', 'trailing\\', ''];
    const result = spawn.sync(process.execPath, ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...args], { encoding: 'utf8' });
    expect(result.error ?? null).toBeNull();
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout.trim())).toEqual(args);
  });

  it.skipIf(process.platform !== 'win32')('preserves literal arguments through a Windows batch wrapper', () => {
    const dir = mkdtempSync(join(tmpdir(), 'deepsea-spawn-'));
    try {
      const script = join(dir, 'echo-args.cjs');
      const batch = join(dir, 'echo-args.cmd');
      writeFileSync(script, 'console.log(JSON.stringify(process.argv.slice(2)));\n');
      writeFileSync(batch, `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`);
      const args = ['hello world', 'literal & punctuation', '%DEEPSEA_TEST_VAR%', '!DEEPSEA_TEST_VAR!'];
      const result = spawn.sync(batch, args, {
        encoding: 'utf8', env: { ...process.env, DEEPSEA_TEST_VAR: 'expanded' },
      });
      expect(result.error ?? null).toBeNull();
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout.trim())).toEqual(args);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
