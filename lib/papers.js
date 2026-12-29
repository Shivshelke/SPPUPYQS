// Shared validation for the public paper catalogue.
function paperQuery(input) {
  const query = { contentType: 'regular' };
  for (const key of ['year', 'branch', 'subject', 'semester', 'search', 'pattern']) {
    const value = input[key];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' || value.length > 200) throw new RangeError('Invalid ' + key);
    if (key === 'search') {
      const escaped = value.trim().replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
      if (!escaped) throw new RangeError('Enter a search term');
      const regex = new RegExp(escaped, 'i');
      query.$and = [{ $or: ['originalName', 'subject', 'branch'].map(field => ({ [field]: regex })) }];
    } else if (key === 'pattern' && value === '2024') {
      query.$or = [{ pattern: '2024' }, { pattern: { $exists: false } }];
    } else {
      query[key] = value;
    }
  }
  if (input.exam === 'insem') query.originalName = /in[\s_-]*sem/i;
  if (input.exam === 'endsem') query.originalName = /end[\s_-]*sem/i;
  if (input.solutions === 'yes') query.solutionUrl = /\S/;
  return query;
}

function pageOffset(page) {
  if (typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page)) throw new RangeError('Invalid page');
  return (Number(page) - 1) * 24;
}

module.exports = { paperQuery, pageOffset };
