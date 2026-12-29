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
