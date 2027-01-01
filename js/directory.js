(() => {
  "use strict";
  const filter = document.getElementById("guide-filter");
  if (!filter) return;
  const query = document.getElementById("guide-query");
  const tools = document.getElementById("guide-tools");
  const collections = document.getElementById("guide-collections");
  const status = document.getElementById("guide-status");
  const clean = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function addCopyButton(item, link) {
    const name = link.lastChild.textContent.trim();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy-tool";
    button.textContent = "Copy link";
    button.setAttribute("aria-label", "Copy link to " + name);
    const message = document.createElement("span");
    message.className = "copy-message";
    message.setAttribute("role", "status");
    item.classList.add("tool-row");
    item.append(button, message);
    let manual, timer, pending = false;
    button.addEventListener("click", async () => {
      if (pending) return;
      pending = true;
      clearTimeout(timer);
      button.textContent = "Copy link";
      message.textContent = "";
      manual?.remove();
      try {
        await navigator.clipboard.writeText(link.href);
        button.textContent = "Copied!";
        message.textContent = "Link copied.";
        timer = setTimeout(() => {
          button.textContent = "Copy link";
          message.textContent = "";
        }, 2500);
      } catch {
        message.textContent = "Copy this link manually";
        manual = document.createElement("input");
        manual.readOnly = true;
        manual.value = link.href;
        manual.setAttribute("aria-label", "Copy this link manually for " + name);
        manual.addEventListener("click", () => manual.select());
        item.append(manual);
        if (document.activeElement === button || document.activeElement === document.body) {
          manual.focus();
          manual.select();
        }
      } finally {
        pending = false;
      }
    });
  }
  const groups = Array.from(document.querySelectorAll("#guide-list article"), card => {
    const game = clean(card.querySelector("h3").textContent + " " + card.dataset.alias);
    const links = Array.from(card.querySelectorAll("li"), item => {
      const kind = item.querySelector(".tool-kind")?.textContent;
      const collection = !!item.querySelector(".collection-kind");
      if (kind || collection) addCopyButton(item, item.querySelector("a"));
      return {
        item,
        tool: !!kind,
        collection,
        words: clean([game, item.querySelector("a").lastChild.textContent,
          collection ? "collections guides reading lists" : "",
          kind ? kind + " tools" : "", item.dataset.keywords].join(" "))
      };
    });
    return { card, links };
  });

  function update() {
    const words = clean(query.value).replace(/\b(calculator|planner)s\b/g, "$1").split(" ").filter(Boolean);
    const onlyTools = tools.getAttribute("aria-pressed") === "true";
    const onlyCollections = collections.getAttribute("aria-pressed") === "true";
    let results = 0, games = 0;
    for (const {card, links} of groups) {
      let count = 0;
      for (const link of links) {
        const matches = (!onlyTools || link.tool) && (!onlyCollections || link.collection) &&
          words.every(word => link.words.includes(word));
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

  function selectMode(hash, sync = false) {
    if (sync && (["#guides", "#tools", "#collections"].includes(location.hash) || !location.hash)) {
      history.replaceState(history.state, "", hash);
    }
    tools.setAttribute("aria-pressed", String(hash === "#tools"));
    collections.setAttribute("aria-pressed", String(hash === "#collections"));
    update();
  }
  function followShortcut() {
    query.value = "";
    selectMode(location.hash);
  }
  window.addEventListener("hashchange", followShortcut);
  // Repeated clicks on the current fragment do not fire hashchange.
  document.querySelectorAll('.home-actions a[href="#tools"], .home-actions a[href="#guides"], .home-actions a[href="#collections"]').forEach(link => {
    link.addEventListener("click", event => {
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
          location.hash === link.hash) followShortcut();
    });
  });
  query.addEventListener("input", update);
  for (const [button, hash] of [[tools, "#tools"], [collections, "#collections"]]) {
    button.addEventListener("click", () => {
      selectMode(button.getAttribute("aria-pressed") === "true" ? "#guides" : hash, true);
    });
  }
  document.getElementById("guide-clear").addEventListener("click", () => {
    query.value = "";
    selectMode("#guides", true);
    query.focus();
  });
  window.addEventListener("pageshow", update);
  filter.hidden = false;
  followShortcut();
})();

// Compare sequential trips. Integer bounds keep totals within safe precision.
(() => {
  const panel = document.getElementById("haul-controls");
  if (!panel) return;
  const inputs = [...panel.querySelectorAll('input[type="number"]')];
  const finish = panel.querySelector('input[type="checkbox"]');
  const details = panel.querySelectorAll(".haul-detail");
  const result = document.getElementById("haul-result");
  const share = document.querySelector("#haul-share input");
  share.addEventListener("focus", () => share.select());
  share.addEventListener("click", () => share.select());
  const time = document.getElementById("time-left");
  const bars = document.getElementById("deadline-bars");
  const verdict = document.getElementById("deadline-result");
  const rule = document.getElementById("deadline-rule");
  function deadline() {
    rule.textContent = finish.checked ? "Include the last return." : "Stop at the last delivery.";
    bars.hidden = true;
    if (!time.validity.valid || inputs.slice(1).some(field => !field.validity.valid)) {
      verdict.textContent = !time.validity.valid ? "Enter 0 to 1,000,000 whole minutes." : "Check the route inputs below.";
      return;
    }
    const amounts = ["A", "B"].map((name, i) => {
      const [load, out, back] = inputs.slice(1 + i * 3, 4 + i * 3).map(field => field.valueAsNumber);
      // A one-way finish saves exactly one return on any nonempty trip sequence.
      const trips = Math.floor((time.valueAsNumber + (finish.checked ? 0 : back)) / (out + back));
      const total = trips * load;
      const row = bars.children[i];
      row.querySelector("b").textContent = "Route " + name + " · " + total.toLocaleString("en-US") + (total === 1 ? " unit" : " units");
      row.querySelector("small").textContent = trips + (trips === 1 ? " load" : " loads") + " × " + load + " · " + out + " min out, " + back + " back";
      return total;
    });
    const max = Math.max(...amounts);
    amounts.forEach((amount, i) => {
      bars.children[i].querySelector("i").style.width = (max ? 100 * amount / max : 0) + "%";
    });
    const gap = Math.abs(amounts[0] - amounts[1]);
    verdict.textContent = !max ? "Neither route fits." : !gap ? "Both routes move the same amount." :
      "Route " + (amounts[0] > amounts[1] ? "A" : "B") + " moves " + gap.toLocaleString("en-US") + (gap === 1 ? " more unit." : " more units.");
    bars.hidden = false;
  }
  time.addEventListener("input", deadline);
  document.getElementById("deadline-controls").hidden = false;
  function update() {
    deadline();
    if (inputs.some(input => !input.validity.valid)) {
      share.value = "";
      share.disabled = true;
      details.forEach(line => line.textContent = "");
      result.textContent = "Use whole numbers from 1 to 1,000,000. Return time can also be zero.";
      return;
    }
    const [units, ...routes] = inputs.map(input => input.valueAsNumber);
    share.disabled = false;
    share.value = document.querySelector('link[rel="canonical"]').href +
      "#haul=" + [units, ...routes, Number(finish.checked)].join(",");
    const totals = [0, 1].map(i => {
      const [capacity, delivery, back] = routes.slice(i * 3, i * 3 + 3);
      const trips = Math.ceil(units / capacity);
      const returns = finish.checked ? trips : trips - 1;
      const minutes = trips * delivery + returns * back;
      const last = units - (trips - 1) * capacity;
      details[i].textContent = minutes + " min · " + trips + (trips === 1 ? " trip" : " trips") +
        " · " + returns + (returns === 1 ? " return" : " returns") + " · final load " + last + "/" + capacity +
        " · spare capacity " + (capacity - last);
      return minutes;
    });
    const gap = totals[0] - totals[1];
    result.textContent = gap === 0 ? "Both routes take " + totals[0] + " minutes." :
      "Route " + (gap < 0 ? "A" : "B") + " saves " + Math.abs(gap) + " min.";
  }
  panel.addEventListener("input", update);
  panel.querySelector("button").addEventListener("click", () => {
    inputs.forEach(input => input.value = input.defaultValue);
    finish.checked = false;
    time.value = time.defaultValue;
    update();
  });
  panel.hidden = false;
  function restore() {
    if (!location.hash.startsWith("#haul=")) return;
    const raw = location.hash.slice(6);
    const values = raw.split(",").map(Number);
    if (!/^(?:\d{1,7},){7}[01]$/.test(raw) ||
        inputs.some((input, i) => values[i] < Number(input.min) || values[i] > Number(input.max))) {
      result.textContent = "This link has invalid inputs. Your current values are unchanged.";
    } else {
      inputs.forEach((input, i) => input.value = values[i]);
      finish.checked = values[7] === 1;
      update();
    }
    document.getElementById("haul").scrollIntoView();
  }
  update();
  window.addEventListener("hashchange", restore);
  window.addEventListener("pageshow", event => { if (event.persisted) update(); });
  restore();
})();
