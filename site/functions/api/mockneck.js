// GET  /api/mockneck  -> how many of each color/size are left
// POST /api/mockneck  -> checks the order, then returns a Square checkout link
// Prices and stock come from mockneck.json, never from the browser.
// Uses the same settings as order.js: SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID, SQUARE_ENV.

const SQUARE_VERSION = "2025-01-23";
const MAX_ITEMS = 12;
const usd = (d) => ({ amount: Math.round(d * 100), currency: "USD" });
const fail = (status, error, extra) => Response.json({ ok: false, error, ...extra }, { status });
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

async function sq(env, path, body) {
  const base = env.SQUARE_ENV === "sandbox" ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
  const res = await fetch(base + path, {
    method: "POST", body: JSON.stringify(body),
    headers: { Authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN, "Square-Version": SQUARE_VERSION, "Content-Type": "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(path + ": " + (data.errors || []).map((e) => e.detail || e.code).join("; "));
  return data;
}
const config = async (env, request) => (await env.ASSETS.fetch(new URL("/mockneck.json", request.url))).json();
const connected = (env) => !!(env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID);

// Starting stock minus everything already paid for in Square
async function stockLeft(env, cfg) {
  const left = {};
  for (const [c, v] of Object.entries(cfg.colors)) for (const s of cfg.sizes) left[c + "|" + s] = v.stock[s] || 0;
  let cursor;
  do {
    const r = await sq(env, "/v2/orders/search", {
      location_ids: [env.SQUARE_LOCATION_ID], limit: 500, cursor,
      query: { filter: { state_filter: { states: ["OPEN", "COMPLETED"] }, date_time_filter: { created_at: { start_at: cfg.sales_start } } },
        sort: { sort_field: "CREATED_AT", sort_order: "ASC" } },
    });
    for (const o of r.orders || []) {
      if (!(o.tenders || []).length) continue;                                     // not paid
      for (const li of o.line_items || []) {
        const sku = li.metadata && li.metadata.mockneck;
        if (sku && sku in left) left[sku] -= +li.quantity || 0;
      }
    }
    cursor = r.cursor;
  } while (cursor);
  for (const k in left) left[k] = Math.max(0, left[k]);
  return left;
}

export async function onRequestGet({ request, env }) {
  if (!connected(env)) return Response.json({ ok: true, live: false }, NO_STORE);
  try { return Response.json({ ok: true, live: true, left: await stockLeft(env, await config(env, request)) }, NO_STORE); }
  catch (e) { console.log("mockneck stock error", e && e.message); return Response.json({ ok: true, live: false }, NO_STORE); }
}

export async function onRequestPost({ request, env }) {
  if (!connected(env)) return fail(503, "Online checkout isn't switched on yet. Call or text us at (919) 864-1603 and we'll get you taken care of.");
  let body;
  try { body = await request.json(); } catch { return fail(400, "Bad request"); }
  const items = body && body.items, ship = body && body.delivery;
  if (!Array.isArray(items) || !items.length) return fail(400, "Your bag is empty.");
  if (items.length > MAX_ITEMS) return fail(400, "That's a big order! Call us at (919) 864-1603 and we'll set it up.");
  if (ship !== "ship" && ship !== "pickup") return fail(400, "Choose shipping or pickup.");

  const cfg = await config(env, request);
  const own = (o, k) => (typeof k === "string" && Object.hasOwn(o, k) ? o[k] : null);
  const need = {}, lines = [];
  for (const it of items) {
    const color = own(cfg.colors, it && it.color), style = own(cfg.styles, it && it.style);
    if (!color || !style || !cfg.sizes.includes(it.size) || !color.threads.includes(it.thread)) return fail(400, "One of your sweatshirts is missing a choice. Please check it and try again.");
    const I = {};
    for (const k of style.order) {
      I[k] = String((it.initials || {})[k] || "").toUpperCase();
      if (!/^[A-Z]$/.test(I[k])) return fail(400, "Initials need to be single letters, A to Z.");
    }
    const sku = it.color + "|" + it.size;
    need[sku] = (need[sku] || 0) + 1;
    const typed = style.order === "S" ? "Initial " + I.S : `First ${I.F}, Middle ${I.M}, Last ${I.L}`;
    lines.push({
      name: "Monogrammed Mockneck", variation_name: `${it.color} / ${it.size}`, quantity: "1", base_price_money: usd(cfg.price),
      note: `STITCH: ${[...style.order].map((k) => I[k]).join(" ")} | Style: ${style.name} | Thread: ${it.thread} | Left chest | (${typed})`,
      metadata: { mockneck: sku },
    });
  }
  try {
    const left = await stockLeft(env, cfg);
    const short = Object.keys(need).find((k) => need[k] > left[k]);
    if (short) {
      const [c, s] = short.split("|");
      return fail(409, left[short] ? `We only have ${left[short]} left in ${c} ${s}.` : `${c} ${s} just sold out. Pick another size or color.`, { left });
    }
    const how = ship === "ship" ? "SHIP" : "PICKUP";
    const options = {
      redirect_url: new URL("/mocknecks?paid=1", request.url).href,
      merchant_support_email: "contact@churchmerch.store",
      ask_for_shipping_address: ship === "ship",
      accepted_payment_methods: { apple_pay: true, google_pay: true },
    };
    if (ship === "ship" && cfg.shipping > 0) options.shipping_fee = { name: "Shipping", charge: usd(cfg.shipping) };
    const link = await sq(env, "/v2/online-checkout/payment-links", {
      idempotency_key: crypto.randomUUID(),
      order: { location_id: env.SQUARE_LOCATION_ID, reference_id: "MOCKNECK-" + how, line_items: lines, metadata: { delivery: how } },
      checkout_options: options,
      payment_note: `Mockneck order (${lines.length}) - ${how}`,
    });
    return Response.json({ ok: true, url: link.payment_link.url });
  } catch (e) {
    console.log("mockneck checkout error", e && e.message);
    return fail(502, "Checkout didn't load. Give it another try, or call us at (919) 864-1603.");
  }
}
