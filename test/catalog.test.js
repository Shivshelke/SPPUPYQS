const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const code = fs.readFileSync('public/js/catalog.js', 'utf8');

test('shared links restore only known patterns', () => {
  for (const pattern of ['2019', '2024', 'other']) {
    const location = { search: '?pattern=' + pattern };
    assert.equal(vm.runInNewContext(code + '\nselectedPattern()', { URLSearchParams, location }),
      pattern === 'other' ? undefined : pattern);
  }
});

test('offline cache matches homepage script versions', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const worker = fs.readFileSync('public/sw.js', 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="(\/(?:js|css)\/[^"]+\?v=[^"]+)"/g))
    assert.ok(worker.includes(path), path);
});
