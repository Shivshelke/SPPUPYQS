const paperRequests = new Map();

function selectedPattern() {
  const value = new URLSearchParams(location.search).get('pattern');
  return ['2019', '2024'].includes(value) ? value : undefined;
}

function showPaperError(container, error, retry, append = false) {
  const box = document.createElement('div');
  box.className = 'empty-state';
  box.setAttribute('role', 'alert');
  box.textContent = navigator.onLine === false ? 'You are offline. ' :
    error.message === 'server' ? 'Server could not load results. ' : 'Connection failed. ';
  const button = document.createElement('button');
  button.textContent = 'Retry';
  button.onclick = () => { box.remove(); retry(); };
  box.append(button);
  if (append) container.append(box);
  else container.replaceChildren(box);
}

async function subjectList(params) {
  const response = await fetch('/api/subjects?' + new URLSearchParams(params));
  if (!response.ok) throw Error('server');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error('server');
  return rows;
}

async function loadPapers(id, params, render) {
  const grid = document.getElementById(id);
  paperRequests.get(id)?.abort();
  const controller = new AbortController();
  paperRequests.set(id, controller);
  const rows = [];
  async function next(page) {
    if (controller.signal.aborted) return;
    const query = new URLSearchParams(params);
    query.set('page', page);
    grid.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch('/api/files?' + query, { signal: controller.signal });
      if (!res.ok) throw Error('server');
      const data = await res.json();
      if (!Array.isArray(data?.items)) throw Error('server');
      if (controller.signal.aborted) return;
      rows.push(...data.items);
      render(rows);
      if (data.hasMore) {
        const more = document.createElement('button');
        more.dataset.more = 'true';
        more.className = 'tag';
        more.textContent = 'Load more papers';
        more.onclick = () => { more.remove(); next(page + 1); };
        grid.append(more);
      }
    } catch (error) {
      if (!controller.signal.aborted) showPaperError(grid, error, () => next(page), page > 1);
    } finally {
      if (!controller.signal.aborted) grid.removeAttribute('aria-busy');
    }
  }
  await next(1);
}

// Build controls from the unfiltered query so resetting restores the current subject.
function browsePapers(id, params, render) {
  const grid = document.getElementById(id);
  const base = new URLSearchParams(params);
  const form = document.createElement('form');
  form.className = 'paper-tools';
  form.setAttribute('aria-label', 'Filter papers');
  function field(key, label, entries) {
    const select = document.createElement('select');
    select.name = key;
    select.setAttribute('aria-label', label);
    select.add(new Option(label, ''));
    for (const [value, text] of entries) select.add(new Option(text, value));
    form.append(select);
  }
  if (!base.has('pattern')) field('pattern', 'All patterns', [['2024','2024'],['2019','2019']]);
  field('exam', 'All exams', [['insem','Insem'],['endsem','Endsem']]);
  field('solutions', 'All papers', [['yes','With solutions']]);
  field('order', 'Pinned first', [['new','Newest uploads'],['old','Oldest uploads']]);
  const reset = document.createElement('button');
  reset.type = 'reset';
  reset.textContent = 'Reset';
  form.append(reset);
  const run = () => {
    const query = new URLSearchParams(base);
    for (const [key, value] of new FormData(form)) if (value) query.set(key, value);
    if (id === 'fileGrid') {
      document.getElementById('dsaTableArea')?.replaceChildren();
      document.getElementById('localSearch').value = '';
      allFiles = [];
    }
    grid.replaceChildren('Loading papers…');
    return loadPapers(id, query, render);
  };
  form.onchange = run;
  form.onreset = () => queueMicrotask(run);
  form.onsubmit = event => event.preventDefault();
  const host = id === 'fileGrid' ? document.getElementById('dsaTableArea') : grid;
  host.parentElement.querySelector('.paper-tools')?.remove();
  host.before(form);
  return run();
}

async function previewPaper(id, token = '', external = false) {
  const dialog = document.getElementById('paperViewer');
  const stage = dialog.querySelector('.pdf-stage');
  const url = '/api/view/' + encodeURIComponent(id) + (token ? '?token=' + encodeURIComponent(token) : '');
  const link = dialog.querySelector('a');
  link.href = url;
  const status = dialog.querySelector('output');
  const [prev, next] = dialog.querySelectorAll('[data-page]');
  prev.disabled = next.disabled = true;
  status.textContent = 'Loading PDF…';
  let task, page = 1;
  const live = () => dialog.open && dialog.onclose === cleanup;
  function cleanup() {
    task?.destroy();
    stage.replaceChildren();
    link.removeAttribute('href');
    prev.onclick = next.onclick = null;
  }
  dialog.onclose = cleanup;
  dialog.showModal();
  function failed() {
    if (!live()) return;
    status.textContent = 'Preview unavailable';
    stage.replaceChildren('Use Open PDF to view the original paper.');
    prev.disabled = next.disabled = true;
  }
  try {
    if (external) {
      const response = await fetch(url + (token ? '&' : '?') + 'viewer=1');
      if (!response.ok) return failed();
      const { viewer } = await response.json();
      if (!live()) return;
      if (viewer) {
        const frame = document.createElement('iframe');
        frame.title = 'Google Drive preview';
        frame.src = viewer;
        frame.style.cssText = 'width:100%;height:100%;border:0';
        stage.replaceChildren(frame);
        status.textContent = 'Drive';
        return;
      }
    }
    const cdn = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
    const pdf = await import(cdn + 'pdf.min.mjs');
    if (!live()) return;
    pdf.GlobalWorkerOptions.workerSrc = cdn + 'pdf.worker.min.mjs';
    task = pdf.getDocument({ url, isEvalSupported: false });
    const doc = await task.promise;
    async function draw(number) {
      if (!live()) return;
      prev.disabled = next.disabled = true;
      const sheet = await doc.getPage(number);
      if (!live()) return;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1800, stage.clientWidth * Math.max(1.6, devicePixelRatio)) / sheet.getViewport({scale:1}).width;
      const viewport = sheet.getViewport({scale});
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await sheet.render({canvasContext:canvas.getContext('2d'), viewport}).promise;
      if (!live()) return;
      stage.replaceChildren(canvas);
      stage.scrollTop = 0;
      page = number;
      status.textContent = page + ' / ' + doc.numPages;
      prev.disabled = page === 1;
      next.disabled = page === doc.numPages;
    }
    prev.onclick = () => draw(page - 1).catch(failed);
    next.onclick = () => draw(page + 1).catch(failed);
    await draw(1);
  } catch { failed(); }
}
