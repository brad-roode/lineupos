// Guest emails via Resend (https://resend.com). Best effort: a failed email never
// fails the booking. Needs RESEND_API_KEY in Netlify env vars. Until a sending
// domain is verified in Resend, EMAIL_FROM stays on resend.dev and Resend only
// delivers to the account owner's own address (fine for testing).
//
// Each school looks after its own guests: emails show the school's name as the
// sender and replies go to the school owner's email (ownerEmail in its settings).

const FROM = () => Netlify.env.get("EMAIL_FROM") || "LineupOS <onboarding@resend.dev>";
const isEmail = (v: unknown) => typeof v === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
// "LineupOS <bookings@lull-labs.com>" -> "Surf School for Faff Lords <bookings@lull-labs.com>"
function fromFor(school: any) {
  const f = FROM();
  const addr = (f.match(/<([^>]+)>/) || [, f])[1];
  const name = String(school?.name || "LineupOS").replace(/["<>]/g, "");
  return `${name} <${addr}>`;
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

const L = (v: any, lang: string) => (v && typeof v === "object" ? v[lang] || v.en : v);

function fmtDate(date: string, lang: string) {
  const d = new Date(date + "T12:00:00+07:00");
  return d.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Ho_Chi_Minh",
  });
}

function wrap(school: any, title: string, bodyHtml: string, link: string, linkText: string) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1b2a33">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:14px;padding:24px;border:1px solid #e3e8ec">
<div style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5d7079;font-weight:700">${esc(school.name)}</div>
<h1 style="font-size:20px;margin:6px 0 16px">${esc(title)}</h1>
${bodyHtml}
<p style="margin:20px 0"><a href="${esc(link)}" style="display:inline-block;background:#0f5f63;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">${esc(linkText)}</a></p>
<p style="font-size:12px;color:#5d7079">${esc(link)}</p>
${isEmail(school.ownerEmail) ? `<p style="font-size:13px;color:#5d7079;margin-top:16px">Questions? Reply to this email to reach ${esc(school.name)}.</p>` : ""}
</div>
<p style="text-align:center;font-size:11px;color:#8a9aa3;margin-top:14px">Powered by LineupOS</p>
</body></html>`;
}

async function send(school: any, to: string, subject: string, html: string) {
  const key = Netlify.env.get("RESEND_API_KEY");
  if (!key || !to) return;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: fromFor(school), to: [to], subject, html,
        ...(isEmail(school?.ownerEmail) ? { reply_to: school.ownerEmail } : {}),
      }),
    });
    if (!r.ok) console.error("resend", r.status, await r.text());
  } catch (err) {
    console.error("resend", err);
  }
}

export async function sendConfirmation(school: any, b: any, manageUrl: string) {
  if (!b.email) return;
  const vi = b.lang === "vi";
  const lesson = school.lessons.find((l: any) => l.id === b.lesson);
  const when = `${fmtDate(b.date, b.lang)} · ${b.time}`;
  const first = String(b.name || "").split(/\s+/)[0];
  const rows = [
    [vi ? "Buổi học" : "Lesson", L(lesson?.name, b.lang)],
    [vi ? "Thời gian" : "When", when],
    [vi ? "Số người" : "Surfers", String(b.surfers)],
    [vi ? "Điểm hẹn" : "Meet at", L(school.meetPoint, b.lang)],
    [vi ? "Thanh toán" : "Payment", b.pay === "qr" ? (vi ? "Đã chuyển cọc qua QR" : "Deposit sent by bank QR") : (vi ? "Trả tại bãi biển" : "Pay at the beach")],
  ].map(([k, v]) => `<tr><td style="padding:6px 0;color:#5d7079;font-size:14px;width:38%">${esc(k)}</td><td style="padding:6px 0;font-size:14px;font-weight:600">${esc(v)}</td></tr>`).join("");
  const body = `<p style="font-size:15px">${vi ? `Chào ${esc(first)}, bạn đã đặt chỗ thành công.` : `Hi ${esc(first)}, you're booked in.`}</p>
<table style="border-collapse:collapse;width:100%">${rows}</table>
<p style="font-size:14px;color:#5d7079">${vi ? "Giữ email này: đường dẫn bên dưới dùng để xác nhận, đổi giờ hoặc hủy." : "Keep this email: the link below is where you confirm, change or cancel."}</p>`;
  await send(school, b.email, vi ? `Đặt chỗ: ${L(lesson?.name, "vi")} ${when}` : `Booked: ${L(lesson?.name, "en")} ${when}`,
    wrap(school, vi ? "Đặt chỗ thành công" : "You're booked", body, manageUrl, vi ? "Xem đặt chỗ" : "View my booking"));
}

export async function sendWeatherCancel(school: any, b: any, reason: string, manageUrl: string) {
  if (!b.email) return;
  const vi = b.lang === "vi";
  const lesson = school.lessons.find((l: any) => l.id === b.lesson);
  const when = `${fmtDate(b.date, b.lang)} · ${b.time}`;
  const first = String(b.name || "").split(/\s+/)[0];
  const body = `<p style="font-size:15px">${vi
    ? `Chào ${esc(first)}, rất tiếc ${esc(school.name)} phải hủy buổi ${esc(L(lesson?.name, "vi"))} lúc ${esc(when)} vì ${esc(reason)}.`
    : `Hi ${esc(first)}, sorry — ${esc(school.name)} has cancelled your ${esc(L(lesson?.name, "en"))} at ${esc(when)} because of ${esc(reason)}.`}</p>
<p style="font-size:14px">${vi ? "Tiền cọc của bạn vẫn an toàn. Dùng đường dẫn bên dưới để chọn giờ khác hoặc yêu cầu hoàn tiền." : "Your deposit is safe. Use the link below to pick a new time or ask for a refund."}</p>`;
  await send(school, b.email, vi ? `Hủy vì điều kiện: ${when}` : `Lesson cancelled (conditions): ${when}`,
    wrap(school, vi ? "Buổi học bị hủy" : "Your lesson is cancelled", body, manageUrl, vi ? "Chọn giờ khác hoặc hoàn tiền" : "Rebook or request a refund"));
}

export async function sendReminder(school: any, b: any, manageUrl: string) {
  if (!b.email) return;
  const vi = b.lang === "vi";
  const lesson = school.lessons.find((l: any) => l.id === b.lesson);
  const when = `${fmtDate(b.date, b.lang)} · ${b.time}`;
  const first = String(b.name || "").split(/\s+/)[0];
  const rows = [
    [vi ? "Buổi học" : "Lesson", L(lesson?.name, b.lang)],
    [vi ? "Thời gian" : "When", when],
    [vi ? "Điểm hẹn" : "Meet at", L(school.meetPoint, b.lang)],
  ].map(([k, v]) => `<tr><td style="padding:6px 0;color:#5d7079;font-size:14px;width:38%">${esc(k)}</td><td style="padding:6px 0;font-size:14px;font-weight:600">${esc(v)}</td></tr>`).join("");
  const ask = b.confirmed
    ? (vi ? "Hẹn gặp bạn ngày mai. Nếu có thay đổi, dùng đường dẫn bên dưới." : "See you tomorrow. If anything changes, use the link below.")
    : (vi ? "Bạn sẽ đến chứ? Nhấn nút bên dưới để xác nhận, hoặc hủy nếu không đến được." : "Will you be there? Tap the button to confirm, or cancel if you can't make it.");
  const body = `<p style="font-size:15px">${vi ? `Chào ${esc(first)}, nhắc bạn buổi học ngày mai.` : `Hi ${esc(first)}, a reminder about your lesson tomorrow.`}</p>
<table style="border-collapse:collapse;width:100%">${rows}</table>
<p style="font-size:14px;font-weight:600;margin-top:14px">${ask}</p>`;
  await send(school, b.email, vi ? `Ngày mai: ${L(lesson?.name, "vi")} ${b.time}` : `Tomorrow: ${L(lesson?.name, "en")} ${b.time}`,
    wrap(school, vi ? "Nhắc lịch ngày mai" : "Your lesson is tomorrow", body, manageUrl,
      b.confirmed ? (vi ? "Xem đặt chỗ" : "View my booking") : (vi ? "Có, tôi sẽ đến" : "Yes, I'll be there")));
}
