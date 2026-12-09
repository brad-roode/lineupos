import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { getSchool } from "../../shared/schools.mjs";
import { sendConfirmation, sendWeatherCancel } from "./email.mts";
import { runReminders } from "./reminders.mts";

/*
  LineupOS API for every school on the site. Each request names its school
  (header x-school, or ?school=), and each school has its own Blobs store and
  owner passcode (see shared/schools.mjs).

  Storage (Netlify Blobs, one key per record so writes never overwrite each other):
    bk/<date>/<id>        a booking
    ix/<id>               pointer: the booking's date
    cx/<date>/<sessionId> a session cancelled for conditions
    vz/<src>/<ts>-<rand>  a visit from a tracked link
  sessionId = "<lessonId>@<HH:MM>"
*/

const TZ = "Asia/Ho_Chi_Minh";
// Per-request school context: the school's details and its own storage
type Ctx = { S: any; s: ReturnType<typeof getStore> };
const ctxFor = (S: any): Ctx => ({ S, s: getStore({ name: S.store, consistency: "strong" }) });
// What guests and owners may see (no storage or env var names)
const publicSchool = (S: any) => { const { store, passcodeEnv, ownerEmail, ...rest } = S; return rest; };
const isClosedDay = (S: any, date: string) => (S.closedDays || []).includes(new Date(date + "T12:00:00Z").getUTCDay());

// ---------- helpers ----------
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const bad = (msg: string, status = 400) => json({ error: msg }, status);

const rid = (n = 10) => {
  const a = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
};

const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const clean = (s: unknown, max = 80) => String(s ?? "").replace(/[<>]/g, "").trim().slice(0, max);
const cleanSrc = (s: unknown) => clean(s, 40).toLowerCase().replace(/[^a-z0-9-]/g, "") || "";
const cleanEmail = (s: unknown) => { const e = clean(s, 80).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ""; };
const manageUrl = (req: Request, S: any, b: any) => `${new URL(req.url).origin}/${S.id}/b/${b.id}?t=${b.token}`;

function nowVN() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const lessonById = (S: any, id: string) => S.lessons.find((l: any) => l.id === id);
const sessionId = (lesson: string, time: string) => `${lesson}@${time}`;
const isActive = (b: any) => b.status === "booked";

async function bookingsOn({ s }: Ctx, date: string): Promise<any[]> {
  const { blobs } = await s.list({ prefix: `bk/${date}/` });
  const all = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
  return all.filter(Boolean);
}
async function allBookings({ s }: Ctx): Promise<any[]> {
  const { blobs } = await s.list({ prefix: "bk/" });
  const all = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
  return all.filter(Boolean);
}
async function cancelledOn({ s }: Ctx, date: string): Promise<Record<string, any>> {
  const { blobs } = await s.list({ prefix: `cx/${date}/` });
  const out: Record<string, any> = {};
  for (const b of blobs) out[b.key.split("/")[2]] = await s.get(b.key, { type: "json" });
  return out;
}
async function saveBooking({ s }: Ctx, b: any) {
  await s.setJSON(`bk/${b.date}/${b.id}`, b);
  await s.set(`ix/${b.id}`, b.date);
}
async function loadBooking({ s }: Ctx, id: string): Promise<any | null> {
  if (!/^[a-z0-9]{6,20}$/.test(id)) return null;
  const date = await s.get(`ix/${id}`);
  if (!date) return null;
  return s.get(`bk/${date}/${id}`, { type: "json" });
}
async function moveBooking(c: Ctx, b: any, newDate: string) {
  if (b.date !== newDate) await c.s.delete(`bk/${b.date}/${b.id}`);
  b.date = newDate;
  await saveBooking(c, b);
}

// Spots used in one session, ignoring one booking (used when rebooking)
function usedIn(bookings: any[], lesson: string, time: string, ignoreId?: string) {
  const inSession = bookings.filter(
    (b) => b.lesson === lesson && b.time === time && isActive(b) && b.id !== ignoreId,
  );
  return { surfers: inSession.reduce((n, b) => n + (b.surfers || 0), 0), count: inSession.length };
}

async function checkSpace(c: Ctx, date: string, lessonId: string, time: string, surfers: number, ignoreId?: string) {
  const lesson = lessonById(c.S, lessonId);
  if (!lesson) return "Unknown lesson";
  if (!lesson.times.includes(time)) return "Unknown time";
  if (!isDate(date)) return "Bad date";
  if (isClosedDay(c.S, date)) return "The school is closed that day";
  const now = nowVN();
  if (date < now.date || (date === now.date && time <= now.time)) return "That time has already passed";
  if (date > addDays(now.date, c.S.daysAhead + 1)) return "That date is too far ahead";
  if (surfers < 1 || surfers > lesson.maxPerBooking) return `Choose 1 to ${lesson.maxPerBooking} surfers`;
  const cx = await cancelledOn(c, date);
  if (cx[sessionId(lessonId, time)]) return "That session is cancelled because of conditions";
  const used = usedIn(await bookingsOn(c, date), lessonId, time, ignoreId);
  if (lesson.exclusive && used.count > 0) return "That time is already booked";
  if (used.surfers + surfers > lesson.capacity) {
    const left = Math.max(0, lesson.capacity - used.surfers);
    return left === 0 ? "That session is full" : `Only ${left} spot${left === 1 ? "" : "s"} left`;
  }
  return null;
}

function publicBooking(b: any) {
  const { token, ...rest } = b;
  return rest;
}

function ownerOk(req: Request, S: any) {
  const want = Netlify.env.get(S.passcodeEnv);
  return !!want && req.headers.get("x-passcode") === want;
}

// ---------- handler ----------
export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/$/, "") || "/";
  const method = req.method;
  let body: any = {};
  if (method === "POST") {
    try { body = await req.json(); } catch { return bad("Bad request body"); }
  }

  const S = getSchool(req.headers.get("x-school") || url.searchParams.get("school"));
  if (!S) return bad("School not found", 404);
  const c = ctxFor(S);

  try {
    // ----- public -----
    if (path === "/config" && method === "GET") {
      return json({ school: publicSchool(S), now: nowVN() });
    }

    if (path === "/availability" && method === "GET") {
      const date = url.searchParams.get("date");
      if (!isDate(date)) return bad("Bad date");
      const [bks, cx] = await Promise.all([bookingsOn(c, date), cancelledOn(c, date)]);
      const now = nowVN();
      const closed = isClosedDay(S, date);
      const sessions = closed ? [] : S.lessons.flatMap((l: any) =>
        l.times.map((t: string) => {
          const used = usedIn(bks, l.id, t);
          const past = date < now.date || (date === now.date && t <= now.time);
          const left = l.exclusive ? (used.count ? 0 : l.capacity) : Math.max(0, l.capacity - used.surfers);
          return { lesson: l.id, time: t, left, past, cancelled: !!cx[sessionId(l.id, t)] };
        }),
      );
      return json({ date, sessions, closed });
    }

    if (path === "/visit" && method === "POST") {
      const src = cleanSrc(body.src);
      if (src) await c.s.set(`vz/${src}/${Date.now()}-${rid(4)}`, "1");
      return json({ ok: true });
    }

    if (path === "/book" && method === "POST") {
      const lesson = clean(body.lesson, 20), time = clean(body.time, 5), date = clean(body.date, 10);
      const surfers = Number(body.surfers) || 0;
      const name = clean(body.name, 60), phone = clean(body.phone, 30), email = cleanEmail(body.email);
      if (!name) return bad("Please add your name");
      if (phone.replace(/\D/g, "").length < 8) return bad("Please add a WhatsApp or Zalo number");
      if (!email) return bad("Please add a valid email so we can send your booking link");
      if (!body.waiver) return bad("Please tick the swim and waiver box");
      const pay = body.pay === "beach" ? "beach" : "qr";
      const problem = await checkSpace(c, date, lesson, time, surfers);
      if (problem) return bad(problem, 409);
      const b = {
        id: rid(10), token: rid(16), lesson, time, date, surfers, name, phone, email,
        channel: body.channel === "zalo" ? "zalo" : "whatsapp",
        lang: body.lang === "vi" ? "vi" : "en",
        pay, paid: pay === "qr" ? "claimed" : "unpaid",
        status: "booked", attended: null, confirmed: false,
        src: cleanSrc(body.src) || "direct", walkin: false,
        createdAt: new Date().toISOString(), history: [] as any[],
      };
      await saveBooking(c, b);
      await sendConfirmation(S, b, manageUrl(req, S, b));
      return json({ id: b.id, token: b.token });
    }

    // Guest manage: needs id + token
    if (path.startsWith("/booking")) {
      const id = clean(method === "GET" ? url.searchParams.get("id") : body.id, 20);
      const token = clean(method === "GET" ? url.searchParams.get("t") : body.t, 20);
      const b = await loadBooking(c, id);
      if (!b || b.token !== token) return bad("Booking not found", 404);

      if (path === "/booking" && method === "GET") {
        const cx = await cancelledOn(c, b.date);
        const cancelInfo = cx[sessionId(b.lesson, b.time)] || null;
        return json({ booking: publicBooking(b), cancelInfo, school: publicSchool(S), now: nowVN() });
      }
      if (path === "/booking/confirm" && method === "POST") {
        if (b.status !== "booked") return bad("This booking can't be confirmed");
        b.confirmed = true;
        b.history.push({ at: new Date().toISOString(), what: "confirmed by guest" });
        await saveBooking(c, b);
        return json({ booking: publicBooking(b) });
      }
      if (path === "/booking/rebook" && method === "POST") {
        if (!["booked", "weather"].includes(b.status)) return bad("This booking can't be moved");
        const date = clean(body.date, 10), time = clean(body.time, 5);
        const problem = await checkSpace(c, date, b.lesson, time, b.surfers, b.id);
        if (problem) return bad(problem, 409);
        b.history.push({ at: new Date().toISOString(), what: `moved from ${b.date} ${b.time}` });
        b.time = time; b.status = "booked"; b.confirmed = true; b.attended = null;
        await moveBooking(c, b, date);
        return json({ booking: publicBooking(b) });
      }
      if (path === "/booking/refund" && method === "POST") {
        if (b.status !== "weather") return bad("Refunds here are only for lessons cancelled because of conditions");
        b.status = "refund-requested";
        b.history.push({ at: new Date().toISOString(), what: "refund requested" });
        await saveBooking(c, b);
        return json({ booking: publicBooking(b) });
      }
      if (path === "/booking/cancel" && method === "POST") {
        if (b.status !== "booked") return bad("This booking can't be cancelled");
        b.status = "cancelled";
        b.history.push({ at: new Date().toISOString(), what: "cancelled by guest" });
        await saveBooking(c, b);
        return json({ booking: publicBooking(b) });
      }
      return bad("Not found", 404);
    }

    // ----- owner -----
    if (path.startsWith("/owner")) {
      if (!ownerOk(req, S)) return bad("Wrong passcode", 401);

      if (path === "/owner/login" && method === "POST") return json({ ok: true });

      if (path === "/owner/day" && method === "GET") {
        const date = url.searchParams.get("date");
        if (!isDate(date)) return bad("Bad date");
        const [bks, cx] = await Promise.all([bookingsOn(c, date), cancelledOn(c, date)]);
        return json({ date, bookings: bks, cancelled: cx, school: publicSchool(S), now: nowVN() });
      }

      if (path === "/owner/walkin" && method === "POST") {
        const lesson = clean(body.lesson, 20), time = clean(body.time, 5), date = clean(body.date, 10);
        const surfers = Number(body.surfers) || 1;
        const problem = await checkSpace(c, date, lesson, time, surfers);
        if (problem && problem !== "That time has already passed") return bad(problem, 409);
        const paid = ["cash", "qr", "unpaid"].includes(body.paid) ? body.paid : "unpaid";
        const b = {
          id: rid(10), token: rid(16), lesson, time, date, surfers,
          name: clean(body.name, 60) || "Walk-in", phone: clean(body.phone, 30),
          channel: "whatsapp", lang: "en", pay: "beach", paid,
          status: "booked", attended: null, confirmed: true,
          src: "walk-in", walkin: true, createdAt: new Date().toISOString(), history: [],
        };
        await saveBooking(c, b);
        return json({ booking: b });
      }

      if (path === "/owner/add-ota" && method === "POST") {
        // Booking copied in by hand from Klook / Airbnb / Booking.com etc.
        const lesson = clean(body.lesson, 20), time = clean(body.time, 5), date = clean(body.date, 10);
        const surfers = Number(body.surfers) || 1;
        const problem = await checkSpace(c, date, lesson, time, surfers);
        if (problem) return bad(problem, 409);
        const b = {
          id: rid(10), token: rid(16), lesson, time, date, surfers,
          name: clean(body.name, 60) || "Guest", phone: clean(body.phone, 30),
          channel: "whatsapp", lang: "en", pay: "beach", paid: "ota",
          status: "booked", attended: null, confirmed: false,
          src: cleanSrc(body.src) || "ota", walkin: false, createdAt: new Date().toISOString(), history: [],
        };
        await saveBooking(c, b);
        return json({ booking: b });
      }

      if (path === "/owner/mark" && method === "POST") {
        const b = await loadBooking(c, clean(body.id, 20));
        if (!b) return bad("Booking not found", 404);
        if (body.attended !== undefined) b.attended = ["came", "no"].includes(body.attended) ? body.attended : null;
        if (body.paid !== undefined && ["unpaid", "claimed", "cash", "qr", "ota"].includes(body.paid)) b.paid = body.paid;
        if (body.status !== undefined && ["booked", "cancelled", "refunded"].includes(body.status)) b.status = body.status;
        b.history.push({ at: new Date().toISOString(), what: "updated by owner" });
        await saveBooking(c, b);
        return json({ booking: b });
      }

      if (path === "/owner/cancel-session" && method === "POST") {
        const date = clean(body.date, 10);
        if (!isDate(date)) return bad("Bad date");
        const sessions: string[] = Array.isArray(body.sessions) ? body.sessions.map((s: any) => clean(s, 30)) : [];
        const reason = clean(body.reason, 120) || "conditions";
        if (!sessions.length) return bad("Pick at least one session");
        const s = c.s;
        const bks = await bookingsOn(c, date);
        const affected: any[] = [];
        for (const sid of sessions) {
          const [lesson, time] = sid.split("@");
          if (!lessonById(S, lesson)) continue;
          await s.setJSON(`cx/${date}/${sid}`, { reason, at: new Date().toISOString() });
          for (const b of bks.filter((x) => x.lesson === lesson && x.time === time && isActive(x))) {
            b.status = "weather";
            b.history.push({ at: new Date().toISOString(), what: `cancelled for conditions: ${reason}` });
            await saveBooking(c, b);
            affected.push(b);
          }
        }
        await Promise.all(affected.map((b) => sendWeatherCancel(S, b, reason, manageUrl(req, S, b))));
        return json({ affected });
      }

      if (path === "/owner/reopen-session" && method === "POST") {
        const date = clean(body.date, 10), sid = clean(body.session, 30);
        if (!isDate(date)) return bad("Bad date");
        await c.s.delete(`cx/${date}/${sid}`);
        return json({ ok: true });
      }

      if (path === "/owner/send-reminders" && method === "POST") {
        // Same job as the 18:00 scheduled run, started by hand from the dashboard.
        return json(await runReminders(url.origin, S));
      }

      if (path === "/owner/stats" && method === "GET") {
        const from = url.searchParams.get("from") || "0000-00-00";
        const to = url.searchParams.get("to") || "9999-99-99";
        const all = (await allBookings(c)).filter((b) => b.date >= from && b.date <= to);
        const s = c.s;
        const { blobs: cxBlobs } = await s.list({ prefix: "cx/" });
        const { blobs: vzBlobs } = await s.list({ prefix: "vz/" });
        const visits: Record<string, number> = {};
        for (const v of vzBlobs) {
          const [, src, stamp] = v.key.split("/");
          const ts = Number(stamp.split("-")[0]);
          const d = new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
          if (d >= from && d <= to) visits[src] = (visits[src] || 0) + 1;
        }
        return json({
          bookings: all.map(publicBooking),
          weatherCancels: cxBlobs.filter((b) => { const d = b.key.split("/")[1]; return d >= from && d <= to; }).length,
          visits,
        });
      }

      return bad("Not found", 404);
    }

    return bad("Not found", 404);
  } catch (err: any) {
    console.error(err);
    return bad("Something went wrong. Please try again.", 500);
  }
};

export const config: Config = { path: "/api/*" };
