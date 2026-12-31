(() => {
  const $ = id => document.getElementById(id);
  const groups = Array.from(document.querySelectorAll('.game-group'));
  const catalog = new Map();
  const picks = new Map();
  const limit = 8;
  const normalize = text => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const button = (text, label, click) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    el.setAttribute('aria-label', label);
    el.addEventListener('click', click);
    return el;
  };
  for (const group of groups) {
    const game = group.querySelector('h2').textContent;
    $('game').add(new Option(game, group.id));
    for (const link of group.querySelectorAll('li a')) {
      const url = new URL(link.href);
      // Preserve established page keys, including Crop planner. Two Starsector
      // tools share one page but must open and save independently.
      const base = url.hostname.split('.')[0] + url.pathname.replaceAll('/', '.').replace(/\.$/, '');
      const id = url.hash === '#trade-plan' ? base + '.trade-plan' : base;
      const row = link.closest('li');
      if (row.dataset.pick) picks.set(row.dataset.pick, id);
      const task = row.closest('.task');
      const search = normalize([game, task.querySelector('h3').textContent, link.textContent,
        url.pathname, row.dataset.tool, row.dataset.terms].join(' '));
      const toggle = button('+', 'Add ' + link.textContent, () => change(id));
      row.append(toggle);
      catalog.set(id, {game, group, row, link, search, toggle});
    }
  }
  let list = [];
  const address = () => location.pathname + (list.length ? '#read=' + list.join(',') : '');
  function paint(message) {
    $('manual').hidden = true;
    $('saved').replaceChildren();
    for (const id of list) {
      const {game, link} = catalog.get(id);
      const li = document.createElement('li');
      const title = document.createElement('small');
      title.textContent = game;
      const remove = button('×', 'Remove ' + link.textContent, () => {
        const index = list.indexOf(id);
        change(id);
        const remain = $('saved').querySelectorAll('button');
        (remain[Math.min(index, remain.length - 1)] || $('keyword')).focus();
      });
      li.append(remove, title, link.cloneNode(true));
      $('saved').append(li);
    }
    for (const [id, {toggle, link}] of catalog) {
      const active = list.includes(id);
      toggle.textContent = active ? '✓' : '+';
      toggle.setAttribute('aria-pressed', String(active));
      toggle.setAttribute('aria-label', (active ? 'Unpin ' : 'Add ') + link.textContent);
      toggle.disabled = !active && list.length >= limit;
    }
    $('copy').disabled = $('markdown').disabled = $('empty').disabled = !list.length;
    $('feedback').textContent = message;
    $('list-title').textContent = 'Your reading list' + (list.length ? ' (' + list.length + '/' + limit + ')' : '');
    for (const jump of document.querySelectorAll('.jump')) {
      jump.hidden = !list.length;
      jump.textContent = 'View reading list (' + list.length + '/' + limit + ')';
    }
  }
  function change(id) {
    if (id === null) list = [];
    else if (list.includes(id)) list = list.filter(key => key !== id);
    else if (list.length < limit) list.push(id);
    history.replaceState(null, '', address());
    paint(list.length === limit ? 'List full. Remove a guide to add another.' : '');
  }
  function restore() {
    const keys = location.hash.startsWith('#read=') ? location.hash.slice(6).split(',').map(key =>
      key.replace(/^rimworld\./, 'colony.')) : [];
    list = [...new Set(keys.filter(key => catalog.has(key)))].slice(0, limit);
    paint(keys.length === list.length ? '' : 'Only available guides were loaded, up to eight.');
  }
  function filter() {
    const terms = normalize($('keyword').value).split(' ');
    let count = 0;
    for (const {row, search, group} of catalog.values()) {
      row.hidden = ($('tools-only').checked && !row.dataset.tool) ||
        Boolean($('game').value && $('game').value !== group.id) || !terms.every(term => search.includes(term));
      if (!row.hidden) count++;
    }
    for (const group of groups) {
      for (const task of group.querySelectorAll('.task')) task.hidden = !task.querySelector('li:not([hidden])');
      group.hidden = !group.querySelector('.task:not([hidden])');
    }
    $('matches').textContent = count ? count + (count === 1 ? ' match' : ' matches') : 'No matches. Try another term or reset the filters.';
  }
  $('empty').addEventListener('click', () => { change(null); $('keyword').focus(); });
  async function copyList(markdown) {
    // Only export catalog links. Keep fragment targets for individual tools.
    const text = markdown ? list.map((id, index) => {
      const {game, link} = catalog.get(id);
      const title = (game + ' · ' + link.textContent).replace(/[\\[\]]/g, '\\$&');
      return (index + 1) + '. [' + title + '](' + link.href + ')';
    }).join('\n') : location.origin + address();
    $('manual').hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      $('feedback').textContent = markdown ? 'Markdown copied.' : 'List link copied.';
    } catch {
      $('manual').value = text;
      $('manual').hidden = false;
      $('manual').focus();
      $('manual').select();
      $('feedback').textContent = 'Copy the selected text.';
    }
  }
  $('copy').addEventListener('click', () => copyList(false));
  $('markdown').addEventListener('click', () => copyList(true));
  for (const preset of $('starters').querySelectorAll('button')) {
    const ids = preset.dataset.pack.split(',').map(key => picks.get(key));
    if (!ids.every(id => catalog.has(id))) {
      preset.hidden = true;
      continue;
    }
    preset.setAttribute('aria-label', 'Add ' + preset.textContent + ' to your reading list');
    preset.addEventListener('click', () => {
      const next = [...new Set([...list, ...ids])];
      const added = next.length - list.length;
      if (next.length > limit) {
        const excess = next.length - limit;
        paint('Remove ' + excess + (excess === 1 ? ' item' : ' items') + ' to fit this quick list.');
      } else {
        list = next;
        history.replaceState(null, '', address());
        paint(added ? 'Added ' + added + (added === 1 ? ' item.' : ' items.') : 'Already on your list.');
      }
      $('list-title').tabIndex = -1;
      $('list-title').focus();
    });
  }
  $('tools-only').addEventListener('change', filter);
  $('keyword').addEventListener('input', filter);
  $('game').addEventListener('change', filter);
  $('reset').addEventListener('click', () => {
    $('keyword').value = $('game').value = '';
    $('tools-only').checked = false;
    filter();
    $('keyword').focus();
  });
  for (const task of document.querySelectorAll('.task')) {
    const jump = button('View list', 'View reading list', () => {
      $('list-title').tabIndex = -1;
      $('list-title').focus();
      $('list').scrollIntoView({block:'start'});
    });
    jump.className = 'jump';
    task.append(jump);
  }
  window.addEventListener('hashchange', restore);
  restore();
  filter();
  $('starters').hidden = $('list').hidden = $('filters').hidden = false;
})();
