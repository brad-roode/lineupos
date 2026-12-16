// School set-up for the Da Nang Surf Club test site.
// Everything here is SAMPLE data for testing. Replace with the real school's
// details (from the onboarding form) before real guests use the site.

export const SCHOOL = {
  id: "danang-surf-club",
  store: "lineupos-dnsc", // Netlify Blobs store name (kept from the one-school version)
  passcodeEnv: "OWNER_PASSCODE",
  test: true, // shows the "test site" strip; set false for a real school
  ownerEmail: "roodeb@gmail.com", // guest replies go here (sample school, so Brad)
  name: "Da Nang Surf Club",
  initials: "DN",
  area: { en: "My Khe Beach, Da Nang", vi: "Bãi biển Mỹ Khê, Đà Nẵng" },
  meetPoint: {
    en: "Blue flag in front of lifeguard tower 3, My Khe Beach",
    vi: "Cờ xanh trước chòi cứu hộ số 3, bãi biển Mỹ Khê",
  },
  // Sample contact numbers (not real). International format, no "+".
  whatsapp: "84900000000",
  zalo: "0900000000",
  currency: "VND",
  daysAhead: 14,
  lessons: [
    {
      id: "group",
      name: { en: "Beginner group lesson", vi: "Lớp nhóm cho người mới" },
      desc: {
        en: "2 hours · board + rash vest · max 4 surfers per coach",
        vi: "2 giờ · ván + áo bơi · tối đa 4 người mỗi huấn luyện viên",
      },
      price: 800000, // per surfer
      perSurfer: true,
      deposit: 200000, // per surfer
      capacity: 8, // surfers per session (2 coaches x 4)
      maxPerBooking: 6,
      exclusive: false,
      durationMin: 120,
      times: ["06:00", "08:30", "15:30"],
    },
    {
      id: "private",
      name: { en: "Private lesson", vi: "Lớp riêng" },
      desc: {
        en: "1.5 hours · 1 coach, 1–2 surfers",
        vi: "1,5 giờ · 1 huấn luyện viên, 1–2 người",
      },
      price: 1500000, // per lesson
      perSurfer: false,
      deposit: 300000, // per lesson
      capacity: 2,
      maxPerBooking: 2,
      exclusive: true, // one booking per session
      durationMin: 90,
      times: ["07:00", "09:30", "16:00"],
    },
  ],
};
