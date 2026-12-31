const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const jsonLd = value => JSON.stringify(value).replaceAll('<', '\\u003c');

function subjectContent(html, { base, path, subject, course, files, related, parent, note }) {
  const url = base + path;
  const papers = files.map(file => {
    const name = file.originalName || subject;
    const pattern = file.pattern || '2024';
    const semester = file.semester && file.semester !== 'any' ? ' · Semester ' + file.semester : '';
    const locked = file.downloadGate?.enabled && file.downloadGate.type !== 'none';
    const label = name + ' · ' + pattern + ' pattern' + semester;
    const href = locked ? null : '/api/download/' + encodeURIComponent(file._id);
    const group = /revision|important|probable|^micro\s+[—-]|\bimp[ ._-]+que/i.test(name) ? 'Revision resources'
      : /in[\s_-]*sem/i.test(name) ? 'Insem'
      : /end[\s_-]*sem/i.test(name) ? 'Endsem' : 'Other files';
    return { label, href, pattern, name, group };
  });
  const links = [...new Set(papers.map(p => p.group))].map(group => {
    const items = papers.filter(p => p.group === group).map(({ label, href }) => href
      ? `<a href="${href}">${escapeHtml(label)}</a>`
      : escapeHtml(label) + ' (use Unlock in the paper list)');
    return '<strong>' + group + '</strong><br>' + items.join('<br>');
  }).join('<br>');
  const patterns = [...new Set(papers.map(p => p.pattern))].sort().reverse();
  const exams = ['Insem', 'Endsem'].map(exam => papers.filter(p => p.group === exam).length);
  const subjects = [...related, { name: course, path: parent }];
  const rows = [
    [`Which ${subject} papers are available for SPPU ${course}?`,
      papers.length ? `There ${papers.length === 1 ? 'is 1 file' : 'are ' + papers.length + ' files'} in this collection. Select a title to download it. Locked papers require verification.` :
        'There are no papers in this collection yet.', links],
    [`Which syllabus patterns are listed for ${subject}?`,
      patterns.length ? `Listed patterns include ${patterns.join(' and ')}. Match the pattern on the PDF to your syllabus before studying.` : 'No pattern has been listed yet.'],
    note ? [`What is the exam format in the listed ${subject} paper?`, note.answer] :
    [`How do I find Insem and Endsem papers for ${subject}?`,
      `The filenames identify ${exams[0]} Insem and ${exams[1]} Endsem papers. Use the exam filter to narrow the list. Check the PDF for papers without an exam label.`,
      '<a href="/articles.html#guide-pyq-method">Compare questions by topic</a> · <a href="/#feedback">Request a missing paper</a>'],
    [`Where can I find other SPPU ${course} papers?`,
      'Browse ' + subjects.map(s => s.name).join(', ') + '.',
      subjects.map(s => `<a href="${escapeHtml(s.path)}">${escapeHtml(s.name)}</a>`).join(' · ')]
  ];
  let index = 0;
  html = html.replace(/<details class="faq-item">[\s\S]*?<\/details>/g, () => {
    const [question, answer, extra] = rows[index++];
    return `<details class="faq-item"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}${extra ? '<br>' + extra : ''}</p></details>`;
  });
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (_, source) => {
    const data = JSON.parse(source);
    const graph = data['@graph'];
    const faq = graph.find(node => node['@type'] === 'FAQPage');
    faq['@id'] = url + '#faq';
    faq.mainEntity = rows.map(([name, text]) => ({
      '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text }
    }));
    graph.push({
      '@type': 'CollectionPage', '@id': url, url, name: subject + ' · SPPU ' + course,
      isPartOf: { '@id': base + '/#website' }, hasPart: { '@id': faq['@id'] },
      mainEntity: {
        '@type': 'ItemList', numberOfItems: papers.length,
        itemListElement: papers.map(({ label, href, group }, i) => ({
          '@type': 'ListItem', position: i + 1,
          item: { '@type': 'LearningResource', name: label, learningResourceType: group === 'Revision resources' ? 'Study guide' : 'Question paper',
            ...(href ? { url: base + href } : {}) }
        }))
      }
    });
    return '<script type="application/ld+json">' + jsonLd(data) + '</script>';
  });
}

module.exports = { subjectContent, escapeHtml, jsonLd };
