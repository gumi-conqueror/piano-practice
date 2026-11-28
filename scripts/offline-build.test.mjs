import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'vite';

test('the shared Web/desktop build is offline and loads everything up front', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false, minify: false } });
  assert.ok(!Array.isArray(built) && 'output' in built);
  const index = built.output.find(
    (item) => item.type === 'asset' && item.fileName === 'index.html',
  );
  assert.ok(index && typeof index.source === 'string');
  const policy = index.source.match(/content="(default-src[^"]+)"/)?.[1];
  assert.ok(policy, 'index.html must carry a Content-Security-Policy');
  assert.match(policy, /default-src 'self';/);
  assert.match(policy, /connect-src 'self' ipc: http:\/\/ipc\.localhost;/);
  assert.doesNotMatch(policy, /https?:\/\/(?!ipc\.localhost)|\*|unsafe-eval/);
  const scripts = built.output.filter((item) => item.type === 'chunk');
  assert.ok(
    scripts.every((script) => script.dynamicImports.length === 0),
    'The score renderer and audio must not load lazily after going offline',
  );
});
