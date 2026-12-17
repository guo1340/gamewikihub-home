(() => {
  "use strict";
  const filter = document.getElementById("guide-filter");
  if (!filter) return;
  const query = document.getElementById("guide-query");
  const tools = document.getElementById("guide-tools");
  const status = document.getElementById("guide-status");
  const clean = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const groups = Array.from(document.querySelectorAll("#guide-list article"), card => {
    const game = clean(card.querySelector("h3").textContent + " " + card.dataset.alias);
    const links = Array.from(card.querySelectorAll("li"), item => {
      const kind = item.querySelector(".tool-kind")?.textContent;
      return {
        item,
        tool: !!kind,
        words: clean([game, item.querySelector("a").lastChild.textContent,
          kind ? kind + " tools" : "", item.dataset.keywords].join(" "))
      };
    });
    return { card, links };
  });

  function update() {
    const words = clean(query.value).replace(/\b(calculator|planner)s\b/g, "$1").split(" ").filter(Boolean);
    const onlyTools = tools.getAttribute("aria-pressed") === "true";
    let results = 0, games = 0;
    for (const {card, links} of groups) {
      let count = 0;
      for (const link of links) {
        const matches = (!onlyTools || link.tool) && words.every(word => link.words.includes(word));
        link.item.hidden = !matches;
        if (matches) count++;
      }
      card.hidden = count === 0;
      if (count) games++;
      results += count;
    }
    status.textContent = results
      ? results + (results === 1 ? " result" : " results") + " in " + games + (games === 1 ? " game" : " games")
      : "No matches. Clear the filters or try a game name.";
  }

  query.addEventListener("input", update);
  tools.addEventListener("click", () => {
    tools.setAttribute("aria-pressed", String(tools.getAttribute("aria-pressed") !== "true"));
    update();
  });
  document.getElementById("guide-clear").addEventListener("click", () => {
    query.value = "";
    tools.setAttribute("aria-pressed", "false");
    update();
    query.focus();
  });
  window.addEventListener("pageshow", update);
  filter.hidden = false;
  update();
})();
