const test = require('node:test');
const assert = require('node:assert/strict');
const { cataloguePath, legacyTarget } = require('../lib/catalogue-routes');
const cache = require('../lib/catalogue-cache');

test('canonical paths normalize years, branches and legacy spelling', () => {
  assert.equal(cataloguePath('first', 'FE', 'Maths'), '/first-year-fe-engineering/maths');
  assert.equal(cataloguePath('fourth', 'Computer Engineering'), '/final-year-computer-engineering');
  assert.equal(cataloguePath('second', 'Computer'), cataloguePath('second', 'Computer Engineering'));
  assert.equal(cataloguePath('second','AIML','Data Structures Algoriths'), '/second-year-aiml-engineering/data-structures-algorithms');
});

test('only redirect supported subjects on the matching pattern', () => {
  const rows = [{ year:'second', branch:'Information Technology', subject:'Discrete Mathematics', pattern:'2024' }];
  const path = '/second-year-information-technology-engineering/discrete-mathematics';
  assert.equal(legacyTarget('/discrete-mathematics-sppu-insem-pyq-2024-pattern', rows), path);
  assert.equal(legacyTarget('/sppu-2024-pattern-discrete-mathematics-pyq', rows), path);
  assert.equal(legacyTarget('/sppu-2024-pattern-it-engineering-question-papers', rows), path.split('/discrete')[0]);
  assert.equal(legacyTarget('/sppu-2019-pattern-discrete-mathematics-pyq', rows), null);
  assert.equal(legacyTarget('/missing', rows), null);
});

test('cache coalesces parallel queries and retries after an outage', async () => {
  let calls = 0;
  const read = cache(async () => {
    if (++calls === 1) throw Error('offline');
    return ['paper'];
  });
  await assert.rejects(read(), /offline/);
  await Promise.all([read(),read(),read()]);
  assert.deepEqual(await read(), ['paper']);
  assert.equal(calls, 2);
});
