const { escapeHtml, jsonLd } = require('./subject-seo');
const guides = [
  {
    slug: 'communication-skills',
    old: '/communication-skills-sppu-question-paper-pdf-download-2025-pattern',
    name: 'Communication Skills',
    intro: 'Practise writing clear requests, recording decisions and explaining technical work to different audiences.',
    sections: [
      ['Write an email that gets a decision',
       'A lab booking clashes with a class test. Write to the coordinator in 80 words. Include the original slot, two workable alternatives and the date by which your group needs a reply.',
       'Start with the decision you need. A useful subject line is “Request to move Group B’s Friday lab to Monday”. Give the reason in one sentence. End with a question the coordinator can answer without requesting more information.'],
      ['Turn discussion into minutes',
       'Your project team discussed buying a sensor, borrowing one and simulating the readings. The group chose to borrow one. Meera will ask the lab by Tuesday. If none is available, Ravi will run a simulation on Wednesday.',
       'Record the decision separately from the alternatives. Write two action items with owners and deadlines. Preserve the condition on Ravi’s task so the minutes do not imply that both plans were approved.'],
      ['Explain a technical result twice',
       'A software update reduced median response time from 800 ms to 500 ms. Draft one sentence for the engineering team and one for a client.',
       'For engineers, report the 300 ms reduction and name the test conditions you still need to confirm. For a client, explain that the typical wait fell by 37.5%. Avoid claiming that every request got faster.'],
      ['Check your answer',
       'Underline the main point, circle the intended reader and mark the next action. Read the message aloud once.',
       'Remove phrases that delay the request. Replace vague deadlines such as “soon” with a date, and check names, units and attachments before submitting.']
    ]
  },
  {
    slug: 'cyber-security',
    old: '/sppu-2025-pattern-cyber-security-pyq',
    name: 'Cyber Security',
    intro: 'Review confidentiality, integrity, availability and account protection through campus scenarios.',
    sections: [
      ['Classify the impact of an incident',
       'A student portal reveals a private marksheet, a grade is changed without approval, and the site goes offline on results day. Which security objective does each event affect?',
       'Disclosure affects confidentiality. An unauthorised change affects integrity. An outage affects availability. Pair each answer with a control, such as access restrictions, an approval log or a tested recovery plan.'],
      ['Distinguish authentication from authorisation',
       'A student signs in successfully but cannot edit examination results. Explain why both outcomes are correct.',
       'Authentication establishes identity. Authorisation checks what that identity may do. Students can read their own results while designated staff can submit changes through an approval process.'],
      ['Respond to a suspicious message',
       'A message claims that scholarship payments will stop unless you sign in immediately through a link. Describe three safe steps.',
       'Avoid the link. Open the official portal through a known bookmark and verify the request with the scholarship office. Report the message to campus IT. If you already entered a password, change it on the official site and review active sessions.'],
      ['Plan a backup test',
       'A department backs up attendance records every night. How would you establish whether the records can be recovered?',
       'Restore an authorised test copy in an isolated environment. Compare its dates and record counts with the expected values, time the recovery, and document any missing records. A completed backup log alone cannot show that restoration works.']
    ]
  }
];

function renderGuide(template, guide, base) {
  const url = base + '/guides/' + guide.slug;
  const title = guide.name + ' Practice Questions for SPPU Students | SYNAPSE';
  const other = guides.find(item => item !== guide);
  const body = guide.sections.map(([heading, question, answer], i) =>
    `<article class="article-card" id="practice-${i+1}">
      <span class="article-tag">Practice ${i+1}</span><h2 class="article-title">${escapeHtml(heading)}</h2>
      <div class="article-body"><p>${escapeHtml(question)}</p><h3>Answer guide</h3><p>${escapeHtml(answer)}</p></div>
    </article>`).join('\n');
  const toc = guide.sections.map(([heading], i) =>
    `<a class="toc-link" href="#practice-${i+1}">${i+1}. ${escapeHtml(heading)}</a>`).join('');
  const main = `<div class="page-hero">
    <div class="badge">Academic Knowledge Base</div>
    <h1>${guide.name} Practice Questions</h1>
    <p>${guide.intro} These are original exercises. No verified SPPU ${guide.name} PYQ PDF is currently listed.</p>
    <div class="toc-container"><div class="toc-title">Quick Navigation</div><div class="toc-grid">
      ${toc}<a class="toc-link" href="/#feedback">Request a missing paper</a>
      <a class="toc-link" href="/guides/${other.slug}">${other.name} practice questions</a>
    </div></div>
  </div><div class="content-wrap">${body}</div>`;
  const schema = { '@context':'https://schema.org', '@type':'LearningResource', url,
    name:title, description:guide.intro, learningResourceType:'Practice questions',
    isPartOf:{ '@id':base + '/#website' }, about:guide.name };
  return template.replaceAll('https://sppupyq.vercel.app/articles.html', url)
    .replace(/<title>.*?<\/title>/, '<title>' + title + '</title>')
    .replace(/(<meta property="og:title" content=")[^"]+/, '$1' + title)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]+/g, '$1' + guide.intro)
    .replace(/<meta name="keywords"[^>]*>/, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () =>
      '<script type="application/ld+json">' + jsonLd(schema) + '</script>')
    .replace(/<div class="page-hero">[\s\S]*?<footer>/, () => main + '<footer>');
}

module.exports = { guides, renderGuide };
