(() => {
  const now = Date.now();
  document.querySelectorAll('.sale').forEach(el => {
    const state = now < Date.parse(el.dataset.start) ? 'Scheduled sale' :
      now >= Date.parse(el.dataset.end) ? 'Sale ended' : 'Sale period · check your local store';
    el.querySelector('strong').textContent = state;
  });
  const bar = document.querySelector('.filter');
  if (!bar) return;
  const input = document.getElementById('query');
  const links = [...bar.querySelectorAll('[data-filter]')];
  const rows = [...document.querySelectorAll('.dispatch')];
  const empty = document.getElementById('empty');
  function refresh(){
    const game = links.find(x => x.hash === location.hash)?.dataset.filter || 'all';
    const terms = input.value.toLowerCase().trim().split(/\s+/);
    for (const link of links){
      if (game === link.dataset.filter) link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    let count = 0;
    for (const row of rows){
      row.hidden = (game !== 'all' && game !== row.dataset.game) ||
        !terms.every(term => row.textContent.toLowerCase().includes(term));
      if(!row.hidden) count++;
    }
    document.getElementById('count').textContent = count + (count === 1 ? ' story' : ' stories');
    empty.hidden = !!count;
  }
  bar.hidden = false;
  input.addEventListener('input',refresh);
  window.addEventListener('hashchange',refresh);
  empty.querySelector('button').addEventListener('click',()=>{
    input.value = '';
    location.hash = 'all';
    refresh();
    input.focus();
  });
  refresh();
})();
