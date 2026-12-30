const years = new Set(['first', 'second', 'third', 'fourth']);
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function cataloguePath(year, branch, subject) {
  const level = year === 'fourth' ? 'final' : year;
  const code = year === 'first' ? 'fe' : slug(branch).replace(/-engineering$/, '');
  const prefix = '/' + level + '-year-' + (code ? code + '-' : '') + 'engineering';
  let name = slug(subject);
  if (code === 'aiml' && name === 'data-structures-algoriths') name = 'data-structures-algorithms';
  return name ? prefix + '/' + name : prefix;
}

const aliases = {
  'engineering-mathematics-1': 'engineering-mathematics-i',
  'engineering-mathematics-2': 'engineering-mathematics-ii',
  'engineering-mathematics-3': 'engineering-mathematics-iii',
  'programming-for-problem-solving': 'programming-and-problem-solving',
  'thermodynamics': 'engineering-thermodynamics',
  'database-management-systems': 'database-management-systems-dbms',
  'internet-of-things': 'internet-of-things-iot',
  'probability-and-statistics': 'statistics-and-probability',
  'big-data-analytics': 'data-science-and-big-data-analytics'
};
const branches = {
  'it': 'information-technology', 'entc': 'electronics-telecommunication',
  'electronics-and-telecommunication': 'electronics-telecommunication',
  'artificial-intelligence-and-data-science': 'aids'
};

function legacyTarget(path, files) {
  const name = path.slice(1);
  const prefix = name.match(/^sppu-(2019|2024|2025)-pattern-(.+?)-(pyq|question-papers)$/);
  const suffix = name.match(/^(.+?)-sppu-(?:insem-|endsem-)?(?:pyq|question-paper-pdf-download)-(2019|2024|2025)-pattern$/);
  const branch = name.match(/^sppu-(.+?)-pyq-(?:2019|2024|2025)-pattern$/);
  const short = name.match(/^sppu-pyq-2024-pattern-(entc|aids)$/);
  if (branch || short || prefix?.[3] === 'question-papers') {
    const key = (branch?.[1] || short?.[1] || prefix[2]).replace(/-engineering$/, '');
    const target = cataloguePath('second', branches[key] || key);
    return files.some(f => f.year === 'second' && cataloguePath(f.year, f.branch) === target) ? target : null;
  }
  if (!prefix && !suffix) return null;
  const topic = prefix ? prefix[2] : suffix[1];
  const pattern = (prefix ? prefix[1] : suffix[2]) === '2019' ? '2019' : '2024';
  const matches = [];
  for (const file of files) {
    if (!years.has(file.year) || (!file.branch && file.year !== 'first')) continue;
    const subject = slug(file.subject).replace(/-(2019|2024)-pattern$/, '');
    if (subject !== topic && subject !== aliases[topic]) continue;
    const exact = (file.pattern || '2024') === pattern;
    matches.push({ path: cataloguePath(file.year, file.branch, file.subject),
      score: (exact ? 4 : 0) + (subject === topic ? 2 : 0) + (slug(file.branch) === 'computer-engineering' ? 1 : 0) });
  }
  matches.sort((a,b) => b.score - a.score || a.path.localeCompare(b.path));
  // Do not direct a student to an incompatible syllabus.
  return matches[0]?.score >= 4 ? matches[0].path : null;
}

module.exports = { slug, cataloguePath, legacyTarget };
