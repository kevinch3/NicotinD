import { describe, expect, it } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

/**
 * GitHub drops an invalid issue form from the chooser without failing anything,
 * and with blank issues off that leaves outsiders no way to report a bug.
 */
interface Field {
  type: string;
  id?: string;
  attributes: { label?: string; value?: string; options?: unknown[] };
  validations?: { required?: boolean };
}
interface Form {
  name: string;
  description: string;
  labels: string[];
  body: Field[];
}

const dir = resolve(import.meta.dir, '../.github/ISSUE_TEMPLATE');
const load = (file: string) => parse(readFileSync(join(dir, file), 'utf8'));
const forms = readdirSync(dir)
  .filter((f) => f !== 'config.yml')
  .sort();

describe('issue forms', () => {
  it('offers exactly a bug report and a feature request', () => {
    expect(forms).toEqual(['bug_report.yml', 'feature_request.yml']);
  });

  it.each(forms)('%s is a form GitHub will accept', (file) => {
    const form = load(file) as Form;
    expect(form.name.trim()).toBeTruthy();
    expect(form.description.trim()).toBeTruthy();

    const inputs = form.body.filter((f) => f.type !== 'markdown');
    const ids = inputs.map((f) => f.id);
    const labels = inputs.map((f) => f.attributes.label);
    expect(new Set(ids).size).toBe(inputs.length);
    expect(new Set(labels).size).toBe(inputs.length);

    for (const field of form.body) {
      expect(['markdown', 'input', 'textarea', 'dropdown']).toContain(field.type);
      if (field.type === 'markdown') {
        expect(field.attributes.value?.trim()).toBeTruthy();
        continue;
      }
      expect(field.id).toMatch(/^[\w-]+$/);
      expect([undefined, true, false]).toContain(field.validations?.required);
      expect(field.attributes.label?.trim()).toBeTruthy();
      if (field.type === 'dropdown') {
        const options = field.attributes.options ?? [];
        expect(options.length).toBeGreaterThan(0);
        expect(new Set(options).size).toBe(options.length);
        // YAML reads a bare Yes/No as a boolean, which GitHub rejects.
        expect(options.every((o) => typeof o === 'string')).toBe(true);
      }
    }
  });

  it.each([
    ['bug_report.yml', ['what-happened', 'version', 'platform']],
    ['feature_request.yml', ['problem']],
  ])('%s cannot be submitted empty', (file, required) => {
    const form = load(file) as Form;
    expect(form.body.filter((f) => f.validations?.required === true).map((f) => f.id)).toEqual(
      required,
    );
  });

  it('turns blank issues off and sends questions to Discussions', () => {
    const config = load('config.yml') as {
      blank_issues_enabled: boolean;
      contact_links: { name: string; url: string; about: string }[];
    };
    expect(config.blank_issues_enabled).toBe(false);
    expect(config.contact_links.map((l) => [l.name, l.url])).toEqual([
      [
        'Question or help with setup',
        'https://github.com/kevinch3/NicotinD/discussions/categories/q-a',
      ],
      ['Deployment guide', 'https://github.com/kevinch3/NicotinD/blob/master/docs/deployment.md'],
    ]);
    for (const link of config.contact_links) {
      expect(link.about.trim()).toBeTruthy();
    }
  });
});
