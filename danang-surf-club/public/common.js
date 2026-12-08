// Shared helpers for LineupOS pages
window.LU = (function () {
  const TZ = "Asia/Ho_Chi_Minh";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // Which school this page is for: the first part of the address, e.g. /faff-lords/owner
  const SID = (location.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  const base = location.origin + "/" + SID; // e.g. https://site/faff-lords

  async function api(path, opts = {}) {
    const headers = { "content-type": "application/json", "x-school": SID };
    const pass = opts.owner ? getPass() : null;
    if (pass) headers["x-passcode"] = pass;
    const res = await fetch("/api" + path, {
      method: opts.body ? "POST" : "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error(data.error || "Something went wrong");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function getPass() { try { return localStorage.getItem("lu-pass-" + SID) || ""; } catch (e) { return ""; } }
  function setPass(p) { try { p ? localStorage.setItem("lu-pass-" + SID, p) : localStorage.removeItem("lu-pass-" + SID); } catch (e) {} }

  const todayVN = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  function addDays(date, n) {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function fmtDate(date, lang, opts) {
    const d = new Date(date + "T12:00:00Z");
    return d.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", Object.assign({ timeZone: "UTC" }, opts || { weekday: "short", day: "numeric", month: "short" }));
  }
  function endTime(time, mins) {
    const [h, m] = time.split(":").map(Number);
    const t = h * 60 + m + mins;
    return String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  }
  const money = (n) => new Intl.NumberFormat("vi-VN").format(n) + "₫";

  // Phone number → wa.me format (assumes Vietnam if it starts with 0)
  function waNumber(phone) {
    let d = String(phone || "").replace(/\D/g, "");
    if (d.startsWith("00")) d = d.slice(2);
    if (d.startsWith("0")) d = "84" + d.slice(1);
    return d;
  }
  function zaloNumber(phone) {
    let d = String(phone || "").replace(/\D/g, "");
    if (d.startsWith("84")) d = "0" + d.slice(2);
    return d;
  }
  const waLink = (phone, text) => "https://wa.me/" + waNumber(phone) + "?text=" + encodeURIComponent(text);

  let tTimer;
  function toast(msg) {
    let t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(tTimer); tTimer = setTimeout(() => t.classList.remove("show"), 2800);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Decorative QR pattern (NOT a payment code) for the test site
  function sampleQR(svg) {
    const n = 29; let cells = "", seed = 11;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const inF = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!inF && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    svg.innerHTML = `<g fill="#12202B">${cells}${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</g>`;
  }

  return { SID, base, $, $$, api, getPass, setPass, todayVN, addDays, fmtDate, endTime, money, waNumber, zaloNumber, waLink, toast, copy, esc, sampleQR };
})();
