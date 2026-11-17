import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'vite';

for (const mode of ['production', 'desktop']) {
  test(`${mode} build embeds the correct offline policy`, async () => {
    const built = await build({ mode, logLevel: 'silent', build: { write: false, minify: false } });
    assert.ok(!Array.isArray(built) && 'output' in built);
    const index = built.output.find(
      (item) => item.type === 'asset' && item.fileName === 'index.html',
    );
    assert.ok(index && typeof index.source === 'string');
    const policy = index.source.match(/content="(default-src[^"]+)"/)?.[1];
    assert.ok(policy);
    assert.match(
      policy,
      mode === 'desktop' ? /connect-src ipc: http:\/\/ipc\.localhost;/ : /connect-src 'none';/,
    );
    assert.doesNotMatch(policy, /127\.0\.0\.1|ws:|unsafe-eval/);
    assert.match(policy, /frame-src 'none'/);
    assert.match(policy, /form-action 'none'/);
    const scripts = built.output.filter((item) => item.type === 'chunk');
    assert.ok(
      scripts.every((script) => script.dynamicImports.length === 0),
      'Offline practice must not defer loading a score or audio module',
    );
  });
}
