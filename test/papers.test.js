const test = require('node:test');
const assert = require('node:assert/strict');
const { paperQuery, pageOffset } = require('../lib/papers');

test('search treats punctuation literally', () => {
  for (const term of ['C++', 'A.B', '[math]', '(DSA)', '.*']) {
    const regex = paperQuery({ search: term }).$and[0].$or[0].originalName;
    assert.ok(regex.test(term.toLowerCase()));
    assert.equal(regex.test('AxB'), false);
  }
});
test('pattern stays independent of search', () => {
  assert.equal(paperQuery({ pattern: '2019', search: 'DSA' }).pattern, '2019');
  assert.deepEqual(paperQuery({ pattern: '2024' }).$or,
    [{ pattern: '2024' }, { pattern: { $exists: false } }]);
  assert.throws(() => paperQuery({ search: ['DSA'] }), RangeError);
});
test('page offsets preserve boundaries', () => {
  assert.equal(pageOffset('1'), 0);
  assert.equal(pageOffset('2'), 24);
  for (const bad of ['-1', '0', '1.2', '999999']) assert.throws(() => pageOffset(bad), RangeError);
});
