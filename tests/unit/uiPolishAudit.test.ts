// @ts-expect-error -- Node builtin available in Vitest runtime without @types/node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import strings from '../../content/i18n/strings.json';

const uiModules = import.meta.glob<string>('../../src/ui/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function loadStylesFromDisk(): string {
  const stylesUrl = new URL('../../src/styles/', import.meta.url);
  const files = (readdirSync(stylesUrl.pathname) as string[]).filter((f) =>
    f.endsWith('.css')
  );
  return files
    .map((f) => readFileSync(new URL(f, stylesUrl).pathname, 'utf8') as string)
    .join('\n');
}

describe('T-30 UI Polish & CSS Integrity Audit', () => {
  it('defines every static CSS class referenced by src/ui/*.tsx in src/styles/*.css', () => {
    const cssText = loadStylesFromDisk();
    expect(cssText.length).toBeGreaterThan(1000);

    const definedClasses = new Set<string>();
    for (const match of cssText.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      definedClasses.add(match[1]);
    }

    const undefinedByFile: Record<string, string[]> = {};
    for (const [filePath, src] of Object.entries(uiModules)) {
      const fileName = filePath.split('/').pop() ?? filePath;
      const used = new Set<string>();

      for (const m of src.matchAll(/className="([^"]+)"/g)) {
        for (const cls of m[1].split(/\s+/)) {
          if (cls && !cls.startsWith('{')) used.add(cls);
        }
      }

      for (const m of src.matchAll(/className=\{`([^`]+)`\}/g)) {
        const cleaned = m[1].replace(/[a-zA-Z0-9_-]*\$\{[^}]+\}[a-zA-Z0-9_-]*/g, ' ');
        for (const cls of cleaned.split(/\s+/)) {
          if (cls) used.add(cls);
        }
      }

      const missing = [...used].filter((cls) => !definedClasses.has(cls)).sort();
      if (missing.length > 0) {
        undefinedByFile[fileName] = missing;
      }
    }

    expect(Object.keys(uiModules).length).toBeGreaterThanOrEqual(10);
    expect(undefinedByFile).toEqual({});
  });

  it('provides complete bilingual i18n keys for HUD and Dialogue polish strings', () => {
    for (const lang of ['ar', 'en'] as const) {
      const hud = strings[lang].hud;
      const dialogue = strings[lang].dialogue;

      expect(hud.portraitTooltip.length).toBeGreaterThan(0);
      expect(hud.dossierBtn.length).toBeGreaterThan(0);
      expect(hud.barberTailorBtn.length).toBeGreaterThan(0);
      expect(hud.menuBtn.length).toBeGreaterThan(0);
      expect(hud.askPasserbyPrefix.length).toBeGreaterThan(0);

      expect(dialogue.passerbyBadge.length).toBeGreaterThan(0);
      expect(dialogue.busyPrefix.length).toBeGreaterThan(0);
      expect(dialogue.introduceSelf.length).toBeGreaterThan(0);
    }
  });
});
