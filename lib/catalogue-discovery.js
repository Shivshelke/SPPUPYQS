const { cataloguePath } = require('./catalogue-routes');

function relatedSubjects(rows, current, files) {
  const paths = new Map();
  const semesters = new Set(files.map(f => f.semester).filter(s => s && s !== 'any'));
  const patterns = new Set(files.map(f => f.pattern || '2024'));
  const terms = new Set(current.split('/').pop().split('-').filter(t => t.length > 3 && !['pattern','engineering','2019','2024'].includes(t)));
  for (const f of rows) {
    if (!f.subject) continue;
    const path = cataloguePath(f.year, f.branch, f.subject);
    if (current === path || path === cataloguePath(f.year, f.branch)) continue;
    const shared = path.split('/').pop().split('-').some(t => terms.has(t));
    const score = 4 * patterns.has(f.pattern || '2024') + 2 * semesters.has(f.semester) + Number(shared);
    if (!paths.has(path) || paths.get(path).score < score) paths.set(path, { path, name: f.subject, score });
  }
  // Rotate equally relevant subjects so each page gets different neighbours.
  const ordered = [...paths.values()].sort((a,b) => a.path.localeCompare(b.path));
  const start = ordered.findIndex(s => s.path.localeCompare(current) > 0);
  const rotated = start < 0 ? ordered : ordered.slice(start).concat(ordered.slice(0,start));
  return rotated.sort((a,b) => b.score - a.score).slice(0,4);
}

// Notes apply only to the specific PDF reviewed, never an entire syllabus.
const notes = new Map([
  ['6aecc3b1fb8db23e86e18425', ['VEC-233-RAI', 'Q1(a) asks how to weigh factory jobs against river pollution for four marks. Identify who benefits and who bears the environmental cost.']],
  ['6aecb999508d104d9a0181ad', ['OE-207-WT', 'Q1(b) covers grapes and wine quality. Q2(a) asks for differences between five types of wine. Each carries four marks.']]
]);
function paperNote(files) {
  for (const f of files) {
    const note = notes.get(String(f._id));
    if (note) return { summary: note[0] + ' · Semester III · 35 marks · 2 hours.',
      answer: 'In ' + note[0] + ', choose one question from each pair (1–2, 3–4, 5–6 and 7–8). ' + note[1] };
  }
}
module.exports = { relatedSubjects, paperNote };
