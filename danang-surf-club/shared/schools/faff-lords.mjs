// Faf Lords: built from Rowan's sign-up form (8 Dec 2026, submission #1).
// TEST VERSION. Anything marked TEST was missing or unclear on the form and
// must be checked with the owner before real guests book.

export const SCHOOL = {
  id: "faff-lords",
  store: "lineupos-faff-lords",
  passcodeEnv: "OWNER_PASSCODE_FAFF_LORDS",
  test: true, // shows the "test site" strip; set false before real guests book
  name: "Surf School for Faff Lords",
  initials: "FL",
  area: { en: "Huda Reef, Da Nang", vi: "Huda Reef, Đà Nẵng" },
  meetPoint: {
    en: "Faf Headquarters, outside Huda Reef",
    vi: "Trụ sở Faf, bên ngoài Huda Reef",
  },
  mapsUrl: "https://maps.app.goo.gl/q8CycjGrwgPrTTjt9",
  whatsapp: "84704649347",
  zalo: "0704649347",
  currency: "VND",
  daysAhead: 14,
  // Form: open Mon–Sat. 0 = Sunday.
  closedDays: [0],
  minAge: 8,
  lessons: [
    {
      id: "group",
      // TEST: the form gave "Rowan Nelsen" as the lesson name; confirm with the owner.
      name: { en: "Beginner group lesson", vi: "Lớp nhóm cho người mới" },
      desc: {
        en: "2 hours · board, rash vest, leash and sunscreen included · ages 8+",
        vi: "2 giờ · bao gồm ván, áo bơi, dây chân và kem chống nắng · từ 8 tuổi",
      },
      price: 800000, // per surfer
      perSurfer: true,
      deposit: 200000, // per surfer
      capacity: 6, // form: 6 per session
      maxPerBooking: 6,
      exclusive: false,
      durationMin: 120,
      times: ["06:00", "08:00", "10:00"],
    },
  ],
};
