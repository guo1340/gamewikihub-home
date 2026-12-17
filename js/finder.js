(() => {
  const form = document.getElementById('finder-form');
  const catalog = document.getElementById('catalog');
  const results = document.getElementById('results');
  const cards = [...catalog.querySelectorAll('[data-party]')];
  const weights = {activity: 4, loss: 2, session: 2, pace: 1};
  const fits = (card, key) => card.dataset[key].split(' ').includes(form.elements[key].value);
  function update() {
    const ranked = cards.filter(card => fits(card, 'party')).map(card => {
      const hits = Object.keys(weights).filter(key => fits(card, key));
      return {card, hits, points: hits.reduce((sum, key) => sum + weights[key], 0)};
    }).sort((a, b) => b.points - a.points);
    if (!ranked.length || [...form.querySelectorAll('select')].some(field => !field.value)) {
      results.textContent = 'Choose an option in every field or reset the finder.';
      return;
    }
    const many = form.elements.party.value === 'many';
    document.getElementById('match-title').textContent = many
      ? 'One public war, two roles' : 'Two games to try';
    const winners = ranked.slice(0, 2).map(({card, hits}, index) => {
      const node = card.cloneNode(true);
      node.querySelector('[data-goal="' + (form.elements.session.value === 'short' ? 'long' : 'short') + '"]').remove();
      node.querySelector('.references').remove();
      const reason = document.createElement('p');
      reason.className = 'fit';
      reason.textContent = (index ? '02' : '01') + '  /  ' + ['party', ...hits]
        .map(key => form.elements[key].selectedOptions[0].textContent).join(' · ');
      node.prepend(reason);
      return node;
    });
    results.replaceChildren(...winners);
  }
  form.addEventListener('change', update);
  form.addEventListener('reset', () => setTimeout(update, 0));
  update();
  form.hidden = false;
  catalog.open = false;
  document.getElementById('selection').hidden = false;
})();
