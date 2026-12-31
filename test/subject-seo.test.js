const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { subjectContent } = require('../lib/subject-seo');
const template = fs.readFileSync('public/index.html', 'utf8');
const page = {
  base: 'https://example.org', path: '/second-year-cse-engineering/dsa',
  subject: 'DSA', course: 'Second Year', parent: '/second-year-cse-engineering',
  related: [{ name:'Maths', path:'/second-year-cse-engineering/maths' }]
};
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];

test('subject FAQ and list use actual papers without exposing gated links', () => {
  const files = [
    { _id:'123', originalName:'In-sem <DSA>.pdf', semester:'3', pattern:'2019' },
    { _id:'456', originalName:'Endsem.pdf', pattern:'2024', downloadGate:{enabled:true,type:'both'} }
  ];
  const html = subjectContent(template, { ...page, files });
  assert.match(html, /href="\/api\/download\/123"/);
  assert.doesNotMatch(html, /download\/456|<DSA>/);
  assert.match(html, /1 Insem and 1 Endsem/);
  assert.ok(html.includes(page.related[0].path));
  const data = graph(html);
  const faq = data.find(x => x['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 4);
  for (const q of faq.mainEntity) assert.ok(html.includes(q.name));
  const list = data.find(x => x['@type'] === 'CollectionPage').mainEntity;
  assert.equal(list.numberOfItems, 2);
  assert.equal(list.itemListElement[1].item.url, undefined);
  assert.deepEqual(html.match(/<details[^>]*>/g), template.match(/<details[^>]*>/g));
});

test('empty subjects and special characters produce valid JSON-LD', () => {
  const html = subjectContent(template, {...page, subject:'</script> & Maths', files:[]});
  assert.match(html, /no papers in this collection/);
  assert.ok(graph(html).some(node => node.mainEntity?.numberOfItems === 0));
  assert.ok(html.includes('&lt;/script&gt;'));
});

test('revision files are separate from exam counts', () => {
  const html = subjectContent(template, { ...page, files: [{_id:'1',originalName:'Endsem revision.pdf'}] });
  assert.match(html, /0 Insem and 0 Endsem/);
  assert.match(html, /Revision resources/);
});

const { guides, renderGuide } = require('../lib/study-guides');
for (const guide of guides) {
  test(guide.old + ' has a distinct canonical practice guide', () => {
    const source = fs.readFileSync('public/articles.html','utf8');
    const html = renderGuide(source, guide, page.base);
    const url = page.base + '/guides/' + guide.slug;
    assert.ok(html.includes('rel="canonical" href="' + url + '"'));
    assert.equal((html.match(/<article /g) || []).length, 4);
    assert.match(html, /No verified SPPU/);
    assert.ok(html.includes('<h1>' + guide.name + ' Practice Questions</h1>'));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema.url, url);
    assert.equal(schema['@type'], 'LearningResource');
  });
}

const { relatedSubjects, paperNote } = require('../lib/catalogue-discovery');
test('related links prefer matching syllabus and semester, exclude self and duplicates', () => {
  const rows = ['A','B','C','D','E','F','F'].map((subject,i) => ({
    year:'second', branch:'IT', subject, pattern:i === 0 ? '2019' : '2024', semester:i === 2 || i >= 5 ? '3' : '4'
  }));
  const links = relatedSubjects(rows, '/second-year-it-engineering/c', [rows[2]]);
  assert.deepEqual(links.map(l => l.name), ['F','D','E','B']);
});

test('verified exam details appear in both the FAQ and structured data only for the reviewed paper', () => {
  const files = [{_id:'6aecb999508d104d9a0181ad', originalName:'Wine Technology.pdf'}];
  const note = paperNote(files);
  assert.equal(paperNote([{_id:'other'}]), undefined);
  const html = subjectContent(template, {...page, subject:'Wine Technology', files, note});
  assert.ok(html.includes('<p>' + note.answer + '</p>'));
  assert.ok(graph(html).find(n => n['@type'] === 'FAQPage').mainEntity.some(q => q.acceptedAnswer.text === note.answer));
});

test('important questions and microprocessor papers have distinct resource types', () => {
  const files = ['Imp Question for M2.pdf','Microprocessors Endsem.pdf'].map((originalName,_id) => ({originalName,_id}));
  const html = subjectContent(template, {...page, files});
  const list = graph(html).find(n => n['@type'] === 'CollectionPage').mainEntity;
  assert.deepEqual(list.itemListElement.map(i => i.item.learningResourceType), ['Study guide','Question paper']);
});
