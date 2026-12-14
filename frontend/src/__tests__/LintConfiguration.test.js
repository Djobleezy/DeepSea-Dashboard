// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const cwd = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({ cwd });

function severity(rule) {
  return Array.isArray(rule) ? rule[0] : rule;
}

describe('flat ESLint configuration', () => {
  it.each(['src/App.tsx', 'src/__tests__/AppRouting.test.tsx', 'vite.config.ts'])(
    'keeps the original lint coverage and rule severity for %s', async (path) => {
      expect(await eslint.isPathIgnored(path)).toBe(false);
      const config = await eslint.calculateConfigForFile(path);
      expect(severity(config.rules['@typescript-eslint/no-unused-vars'])).toBe(2);
      expect(severity(config.rules['react-hooks/rules-of-hooks'])).toBe(2);
      expect(severity(config.rules['react-hooks/exhaustive-deps'])).toBe(1);
      expect(severity(config.rules['react-refresh/only-export-components'])).toBe(1);
      expect(config.rules['react-refresh/only-export-components'][1]).toEqual({ allowConstantExport: true });
      expect(severity(config.rules['no-extra-semi'])).toBe(2);
      expect(severity(config.rules['no-inner-declarations'])).toBe(2);
      expect(severity(config.rules['no-mixed-spaces-and-tabs'])).toBe(2);
    },
  );

  it('reports a conditional Hook and an unused variable, rather than silently skipping them', async () => {
    // Use an existing included TSX path so project-aware parsing remains enabled.
    const [result] = await eslint.lintText(`
      import { useState } from 'react';
      export function BadComponent({ enabled }: { enabled: boolean }) {
        const unused = 1;
        if (enabled) useState(0);
        return null;
      }
    `, { filePath: 'src/App.tsx' });
    expect(result.fatalErrorCount).toBe(0);
    expect(result.messages.map(message => message.ruleId)).toEqual(expect.arrayContaining([
      'react-hooks/rules-of-hooks', '@typescript-eslint/no-unused-vars',
    ]));
  });
});
