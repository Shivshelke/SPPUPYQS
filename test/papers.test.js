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

test('exam and solution filters combine with pattern and keyword before pagination', () => {
  const q = paperQuery({pattern:'2019', search:'C++', exam:'insem', solutions:'yes'});
  assert.equal(q.pattern, '2019');
  assert.ok(q.originalName.test('DSA_IN-SEM.pdf'));
  assert.ok(!q.originalName.test('DSA_Endsem.pdf'));
  assert.ok(q.solutionUrl.test('solution.pdf'));
  assert.ok(!q.solutionUrl.test(''));
  assert.ok(paperQuery({exam:'endsem'}).originalName.test('end sem 2025.pdf'));
});
