import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { SCHOOLS } from "../../shared/schools.mjs";
import { sendReminder } from "./email.mts";

/*
  Night-before reminders. Runs every day at 11:00 UTC = 18:00 Vietnam time.
  For every school, emails every booked guest for tomorrow who has an email and hasn't been
  reminded yet, then stamps remindedAt on the booking so it never sends twice.
  Can also be triggered by hand: GET /.netlify/functions/reminders?key=<OWNER_PASSCODE>
*/

const TZ = "Asia/Ho_Chi_Minh";

function todayVN() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// One school (the owner's "send reminders" button), or every school (the 18:00 run)
export async function runReminders(origin: string, only?: any) {
  const list = only ? [only] : Object.values(SCHOOLS);
  const results = [];
  for (const S of list) results.push(await remindSchool(origin, S));
  return only ? results[0] : { schools: results };
}

async function remindSchool(origin: string, S: any) {
  const date = addDays(todayVN(), 1);
  const s = getStore({ name: S.store, consistency: "strong" });
  const { blobs } = await s.list({ prefix: `bk/${date}/` });
  const out = { school: S.id, date, sent: 0, skipped: 0 };
  for (const blob of blobs) {
    const b: any = await s.get(blob.key, { type: "json" });
    if (!b || b.status !== "booked" || !b.email || b.remindedAt) { out.skipped++; continue; }
    await sendReminder(S, b, `${origin}/${S.id}/b/${b.id}?t=${b.token}`);
    b.remindedAt = new Date().toISOString();
    b.history = b.history || [];
    b.history.push({ at: b.remindedAt, what: "reminder emailed" });
    await s.setJSON(blob.key, b);
    out.sent++;
  }
  return out;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const origin = Netlify.env.get("URL") || url.origin;
  // Manual trigger needs the owner passcode; the scheduler calls with no query string.
  if (url.searchParams.has("key")) {
    const want = Netlify.env.get("OWNER_PASSCODE");
    if (!want || url.searchParams.get("key") !== want) return new Response("Wrong passcode", { status: 401 });
  }
  const result = await runReminders(origin);
  console.log("reminders", JSON.stringify(result));
  return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
};

export const config: Config = { schedule: "0 11 * * *" };
