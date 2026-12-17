(() => {
  const games = [
    ['project-zomboid','Project Zomboid','survival','real','solo friends','/guides/first-day-survival','Scavenge a neighborhood and plot a way back. A single risky trip can end a run.'],
    ['rimworld','RimWorld','manage','pause','solo','/getting-started/first-week-survival','Look after a few colonists whose relationships affect daily life. Expect setbacks even when the base runs well.'],
    ['dwarf-fortress','Dwarf Fortress','manage','pause','solo','/beginner-guide/first-fortress-tutorial','Build production chains across a mountain fortress. Diagnosing why a job stalled is part of the game.'],
    ['vintage-story','Vintage Story','survival','real','solo friends','/getting-started/first-day-guide','Learn hands-on crafting and plan for winter. Basic tools take time to make.'],
    ['kenshi','Kenshi','explore','pause','solo','/guides/surviving-first-week','Take a squad between towns and survive bad fights. You set your own goals with little direction.'],
    ['caves-of-qud','Caves of Qud','explore','pause','solo','/beginner-guide/beginner-guide/','Build a strange character and explore turn by turn. Unfamiliar effects demand careful reading.'],
    ['starsector','Starsector','tactics','pause','solo','/beginner-guides/beginner-survival-guide','Fit a fleet and command battles. Fuel and supply bills follow you between fights.'],
    ['mewgenics','Mewgenics','tactics','pause','solo','/guides/beginner-guide','Plan turn-based fights with a changing cast of cats. Your best lineup may be temporary.'],
    ['foxhole','Foxhole','tactics','real','friends many','/guides/logistics-quickstart/','Supply a persistent multiplayer front. Other players shape the war even while you are away.']
  ];
  const panel = document.getElementById('finder');
  const [party, activity, pace] = panel.querySelectorAll('select');
  function update(){
    const score = g => (g[2] === activity.value ? 2 : 0) + (g[3] === pace.value ? 1 : 0);
    const picks = games.filter(g=>g[4].split(' ').includes(party.value))
      .sort((a,b)=>score(b)-score(a)).slice(0,2);
    const result = panel.querySelector('#results');
    result.replaceChildren();
    picks.forEach(([key,name,,,,route,reason])=>{
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = 'https://' + key + '.gamewikihub.com' + route;
      a.textContent = name + ' starter guide →';
      p.append(a, document.createElement('br'), reason);
      result.append(p);
    });
  }
  panel.addEventListener('change',update);
  panel.hidden=false;
  update();
  if(location.hash==='#finder') panel.scrollIntoView();
})();
