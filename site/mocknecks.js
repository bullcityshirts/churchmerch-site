// Monogrammed mockneck page: live preview, bag, Square checkout
(async function () {
  const $ = (s) => document.querySelector(s);
  const SAMPLE = { F: "A", M: "J", L: "M", S: "M" };
  const NAMES = { F: "First", M: "Middle", L: "Last", S: "Your initial" };
  const BOLD = { script: 13, varsity: 16 };                                        // thicken thin letters so they read like thread
  const store = { get() { try { return JSON.parse(sessionStorage.getItem("mk-bag")) || []; } catch { return []; } },
                  set(v) { try { sessionStorage.setItem("mk-bag", JSON.stringify(v)); } catch {} } };
  if (new URLSearchParams(location.search).get("paid")) {
    store.set([]); $("#mk-shop").hidden = true; $("#mk-paid").hidden = false; return;
  }
  const cfg = await (await fetch("mockneck.json")).json();
  let left = {};
  for (const [c, v] of Object.entries(cfg.colors)) for (const s of cfg.sizes) left[c + "|" + s] = v.stock[s] || 0;

  const st = { color: "Natural", size: "", style: "circle", thread: "Navy", initials: { F: "", M: "", L: "", S: "" }, delivery: "ship" };
  let bag = store.get().filter((b) => b && cfg.colors[b.color] && cfg.styles[b.style]);
  const order = () => [...cfg.styles[st.style].order];
  const money = (n) => "$" + (Number.isInteger(n) ? n : n.toFixed(2));
  const free = (c, s) => left[c + "|" + s] - bag.filter((b) => b.color === c && b.size === s).length;

  // ---- Monogram drawing: returns SVG paths that fit a 100x100 box ----
  function mono(style, I) {
    const M = window.MONO, parts = [], put = (g, x, y, k) => parts.push([g[0], x, y, k]);
    let w = 0, h = 0;
    if (style === "circle") {
      put(M.circle.l[I.F], 0, 0, 1); put(M.circle.c[I.L], 0, 0, 1); put(M.circle.r[I.M], 0, 0, 1);
      return wrap(parts, -500, -500, 1000, 1000);
    }
    if (style === "single") { const g = M.classic[I.S]; return wrap([[g[0], 0, 0, 1]], g[1], g[2], g[3] - g[1], g[4] - g[2]); }
    const row = { script: ["F", "L", "M"], classic: ["F", "L", "M"], varsity: ["F", "M", "L"] }[style];
    const big = { script: 1.5, classic: 1.7, varsity: 1 }[style], gap = { script: -38, classic: 26, varsity: 34 }[style];
    let x = 0, top = 1e9, bot = -1e9;
    row.forEach((r, i) => {
      const g = M[style][I[r]], k = i === 1 ? big : 1, mid = (g[2] + g[4]) / 2;    // letters share a center line
      parts.push([g[0], x - g[1] * k, -mid * k, k]);
      top = Math.min(top, (g[2] - mid) * k); bot = Math.max(bot, (g[4] - mid) * k);
      x += (g[3] - g[1]) * k + gap;
    });
    return wrap(parts, 0, top, x - gap, bot - top);
  }
  function wrap(parts, x, y, w, h) {
    const k = Math.min(100 / w, 100 / h);
    const t = `translate(${50 - (x + w / 2) * k} ${50 - (y + h / 2) * k}) scale(${k})`;
    return { t, d: parts.map(([d, px, py, s]) => `<path d="${d}" transform="translate(${px} ${py}) scale(${s})"/>`).join("") };
  }
  const filled = (o) => Object.fromEntries("FMLS".split("").map((k) => [k, o[k] || (k === "S" && (o.L || o.F)) || SAMPLE[k]]));

  function drawStage() {
    const c = cfg.colors[st.color], hex = cfg.threads[st.thread], m = mono(st.style, filled(st.initials));
    $("#mk-photo").setAttribute("href", c.photo);
    $("#mk-svg").setAttribute("aria-label", `${st.color} mockneck with a ${st.thread} ${cfg.styles[st.style].name} monogram on the left chest`);
    const thin = BOLD[st.style] || 2;
    $("#mk-mono").innerHTML = `<g transform="${m.t}" fill="${hex}" stroke="${hex}" stroke-width="${thin}" stroke-linejoin="round" fill-rule="nonzero">${m.d}</g>
      <g transform="${m.t}" fill="url(#mk-stitch)" stroke="none">${m.d}</g>`;
    const dim = order().some((k) => !st.initials[k]);
    $("#mk-sample").hidden = !dim;
  }

  function draw() {
    const col = cfg.colors[st.color];
    if (!col.threads.includes(st.thread)) st.thread = col.threads[0];
    if (st.size && free(st.color, st.size) < 1) st.size = "";
    $("#mk-styles").innerHTML = Object.entries(cfg.styles).map(([id, s]) => {
      const m = mono(id, filled(st.initials));
      return `<button type="button" class="mk-style ${id === st.style ? "on" : ""}" data-style="${id}" aria-pressed="${id === st.style}">
        <svg viewBox="-4 -4 108 108" aria-hidden="true"><g transform="${m.t}" fill="currentColor" stroke="currentColor" stroke-width="${BOLD[id] || 0}" stroke-linejoin="round">${m.d}</g></svg><span>${s.name}</span></button>`;
    }).join("");
    $("#mk-colors").innerHTML = Object.entries(cfg.colors).map(([n, c]) =>
      `<button type="button" class="mk-opt ${n === st.color ? "on" : ""}" data-color="${n}" aria-pressed="${n === st.color}"><i style="background:${c.hex}"></i>${n}</button>`).join("");
    $("#mk-threads").innerHTML = col.threads.map((t) =>
      `<button type="button" class="mk-opt ${t === st.thread ? "on" : ""}" data-thread="${t}" aria-pressed="${t === st.thread}"><i style="background:${cfg.threads[t]}"></i>${t}</button>`).join("");
    $("#mk-sizes").innerHTML = cfg.sizes.map((s) => {
      const n = free(st.color, s);
      return `<button type="button" class="mk-size ${s === st.size ? "on" : ""}" data-size="${s}" aria-pressed="${s === st.size}" ${n < 1 ? "disabled" : ""}><b>${s}</b><small>${n < 1 ? "Sold out" : n <= 3 ? n + " left" : "&nbsp;"}</small></button>`;
    }).join("");
    document.querySelectorAll("[data-ini-wrap]").forEach((w) => { w.hidden = !order().includes(w.dataset.iniWrap); });
    const o = cfg.styles[st.style].order;
    $("#mk-order").textContent = o === "FLM" ? "In this style your last initial goes big in the middle: first, last, middle."
      : o === "FML" ? "In this style your letters read in order: first, middle, last." : "One big letter. First or last, your call.";
    if (st.style === "circle") $("#mk-order").textContent = "In this style your last initial goes in the middle: first, last, middle.";
    drawStage(); drawBag();
  }

  const started = () => order().some((k) => st.initials[k]);
  function drawBag() {
    const n = bag.length + (started() || !bag.length ? 1 : 0), ship = st.delivery === "ship" ? cfg.shipping : 0;
    $("#mk-bag").hidden = !bag.length;
    $("#mk-bag-list").innerHTML = bag.map((b, i) => `<li><span><b>${[...cfg.styles[b.style].order].map((k) => b.initials[k]).join(" ")}</b> ${cfg.styles[b.style].name}, ${b.thread} thread<br><small>${b.color}, ${b.size}</small></span><span>${money(cfg.price)} <button type="button" class="cmd-link" data-remove="${i}" aria-label="Remove sweatshirt ${i + 1}">Remove</button></span></li>`).join("");
    $("#mk-count").textContent = `${n} sweatshirt${n > 1 ? "s" : ""} × ${money(cfg.price)}`;
    $("#mk-sub").textContent = money(n * cfg.price);
    $("#mk-ship").textContent = ship ? money(ship) : "Free";
    $("#mk-ship-label").textContent = st.delivery === "ship" ? "Shipping" : "Pickup in Durham";
    $("#mk-total").textContent = money(n * cfg.price + ship);
    $("#mk-go").textContent = `Check out · ${money(n * cfg.price + ship)}`;
  }

  function err(msg, focus) { const e = $("#mk-err"); e.textContent = msg || ""; e.classList.toggle("show", !!msg); if (msg && focus) { const f = $(focus); if (f) f.focus(); } return !msg; }
  function valid() {
    const miss = order().find((k) => !st.initials[k]);
    if (miss) return err(st.style === "single" ? "Type your initial first." : `Add your ${NAMES[miss].toLowerCase()} initial. No middle name? Try the Single style.`, `[data-ini=${miss}]`);
    if (!st.size) return err("Pick a size.", "#mk-sizes button:not(:disabled)");
    return err("");
  }
  const current = () => ({ color: st.color, size: st.size, style: st.style, thread: st.thread, initials: Object.fromEntries(order().map((k) => [k, st.initials[k]])) });
  function stash() {
    bag.push(current()); store.set(bag);
    st.initials = { F: "", M: "", L: "", S: "" }; st.size = "";
    document.querySelectorAll("[data-ini]").forEach((i) => { i.value = ""; });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset, sel = Object.keys(d).find((k) => ["style", "color", "thread", "size"].includes(k));
    if (sel) { st[sel] = d[sel]; err(""); draw(); const again = [...document.querySelectorAll(`[data-${sel}]`)].find((x) => x.dataset[sel] === d[sel]); if (again) again.focus({ preventScroll: true }); }
    if (d.remove) { bag.splice(+d.remove, 1); store.set(bag); draw(); }
    if (d.zoom) {
      $("#mk-svg").setAttribute("viewBox", d.zoom === "close" ? "490 235 320 348" : "0 60 1000 1130");
      document.querySelectorAll("[data-zoom]").forEach((z) => { z.classList.toggle("on", z === b); z.setAttribute("aria-pressed", z === b); });
    }
  });
  document.querySelectorAll("[data-ini]").forEach((inp) => {
    inp.addEventListener("input", () => {
      inp.value = inp.value.replace(/[^a-z]/gi, "").slice(-1).toUpperCase();
      st.initials[inp.dataset.ini] = inp.value; err(""); draw();
      if (inp.value) { const all = [...document.querySelectorAll("[data-ini]")].filter((x) => x.offsetParent); const nx = all[all.indexOf(inp) + 1]; if (nx && !nx.value) nx.focus(); }
    });
    inp.addEventListener("focus", () => inp.select());
  });
  document.querySelectorAll("[name=mk-delivery]").forEach((r) => r.addEventListener("change", () => { st.delivery = r.value; drawBag(); }));
  $("#mk-more").addEventListener("click", () => { if (!valid()) return; stash(); draw(); $("#mk-panel").scrollIntoView({ behavior: "smooth" }); });
  $("#mk-go").addEventListener("click", async () => {
    if ((started() || !bag.length) && !valid()) return;
    const items = started() ? [...bag, current()] : bag, btn = $("#mk-go");
    btn.disabled = true; btn.textContent = "Opening checkout…"; err("");
    try {
      const r = await fetch("/api/mockneck", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, delivery: st.delivery }) });
      const j = await r.json();
      if (j.ok && /^https:\/\//.test(j.url)) { if (started()) { bag = items; store.set(bag); } location.href = j.url; return; }
      if (j.left) left = j.left;
      draw(); err(j.error || "Checkout didn't load. Give it another try.");
    } catch { err("Checkout didn't load. Give it another try, or call us at (919) 864-1603."); }
    btn.disabled = false; drawBag();
  });
  window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

  draw();
  try { const j = await (await fetch("/api/mockneck")).json(); if (j.left) { left = j.left; draw(); } } catch {}
})();
