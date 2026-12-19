/**
 * English strings: S-01 Home.
 * Section titles mark their one highlighted word with [brackets]
 * (drawn with a hand-drawn underline, see design-system/Highlight).
 */
export const home = {
  eyebrow: "The official blood bank and its registered mobile units",
  heroTitle: "Your blood can save a life today",
  heroText:
    "Register as a donor, find a verified place near you, and get a message only when your blood group is needed.",
  primaryCta: "Become a donor",
  secondaryCta: "Can I donate?",
  trust: {
    free: "Free",
    official: "Official places only",
    everywhere: "All governorates",
  },
  heroImageAlt: "Red blood cells",
  quickStart: {
    title: "Find a place in 3 steps",
    startHere: "Start here",
    groupLabel: "Your blood group",
    groupHint: "Groups with a red dot are needed now.",
    governorateLabel: "Your governorate",
    allGovernorates: "All governorates",
    cta: "Find the nearest place to donate",
  },
  announce: {
    label: "Urgent need",
    needed: "Blood groups {groups} are needed now.",
    calm: "Thank you: every blood group is in good supply today.",
    cta: "Find a place",
    dismiss: "Hide this message",
  },
  backToTop: "Back to top",
  stats: {
    label: "Our work in numbers",
    donors: "Registered donors",
    units: "Units collected this year",
    mobileUnits: "Official mobile units",
    hospitals: "Partner hospitals",
  },
  how: {
    eyebrow: "How it works",
    title: "From a quick check to a saved [life]",
    lead: "Simple, safe steps, whether you give blood or need it for a patient.",
    modeLabel: "Show the steps for",
    modes: { donate: "I want to donate", need: "I need blood" },
    donate: [
      { title: "Register", text: "Create your donor account once, with your blood group and how we may contact you." },
      { title: "Get verified", text: "Our team confirms your details. Your data stays private and is never shown publicly." },
      { title: "Donate at an official place", text: "Visit our centre or a verified mobile van. Every unit is tested." },
      { title: "Get reminded", text: "We tell you when you can donate again, and when your group is needed." },
    ],
    need: [
      { title: "Send an urgent request", text: "Hospital staff send the patient's blood group and how many units are needed." },
      { title: "The hospital confirms", text: "Our team checks the request with the hospital's blood bank." },
      { title: "Compatible donors are alerted", text: "We message donors whose group matches. Their details always stay private." },
      { title: "Donors go to the hospital blood bank", text: "Donors give blood at the hospital or an official place, never through strangers." },
    ],
  },
  who: {
    eyebrow: "Eligibility",
    title: "Who can [donate]?",
    lead: "Most healthy adults can. These are the basics; staff do a short medical check on the day.",
    cards: {
      age: { title: "18 to 60 years old", text: "First-time donors are welcome up to 60." },
      weight: { title: "50 kg or more", text: "So that giving blood is safe for your body." },
      health: { title: "In good health", text: "Feeling well today, with no fever or infection." },
      interval: { title: "Every 3–4 months", text: "Leave at least 3 months between two donations (4 months for women)." },
    },
  },
  quiz: {
    title: "Can you donate? Quick check",
    lead: "4 questions, about 30 seconds.",
    progress: "Question {n} of {total}",
    questions: {
      age: "Are you between 18 and 60 years old?",
      weight: "Do you weigh 50 kg or more?",
      wellToday: "Do you feel well today?",
      interval: "Has it been at least 3 months since your last donation (or have you never donated)?",
    },
    yes: "Yes",
    no: "No",
    likelyTitle: "You can probably donate",
    likelyText: "Great news. Take the full check to be sure, then find an official place near you.",
    notNowTitle: "Maybe not right now",
    notNowText: "One of your answers may mean waiting a little. The full check tells you exactly when.",
    fullCheck: "Take the full check",
    restart: "Start again",
  },
  compat: {
    eyebrow: "Blood groups",
    title: "Who can you [give] to?",
    lead: "Pick your blood group to see who can receive your red cells, and whose red cells you can receive.",
    pick: "Your blood group",
    prompt: "Choose your group above to light up the matches.",
    giveTo: "You can give to",
    receiveFrom: "You can receive from",
    groups: { zero: "{n} groups", one: "{n} group", two: "{n} groups", few: "{n} groups", many: "{n} groups", other: "{n} groups" },
    compatible: "compatible",
    universal: "O− is the universal red-cell donor: your group is always needed.",
    rare: "{group} is a rare group: your donation is always needed.",
    note: "Red cells only. The hospital lab always does the final cross-match before a transfusion.",
    loadFailed: "We could not load the blood group table. Please try again.",
  },
  finalCta: {
    title: "Every drop [counts]",
    text: "Give blood at an official place, or ask your hospital's blood bank when a patient needs it. We are here for both.",
    donate: "Become a donor",
    need: "I need blood",
  },
  places: {
    eyebrow: "Where to donate",
    title: "Donate [near] you this week",
    lead: "Our main centre is open every day, and official mobile units visit universities, malls and clubs.",
    cta: "See all places and the map",
  },
  van: {
    title: "Is this van official?",
    text: "Only donate at registered vans. Enter the code printed on the van to check it in seconds.",
    cta: "Verify",
  },
  urgent: {
    title: "Need blood urgently for a patient?",
    text: "Hospital staff can send an urgent request. Our team verifies it with the hospital and alerts matching donors.",
    cta: "Send an urgent request",
    track: "Track a request",
  },
  faq: {
    eyebrow: "Questions",
    title: "Frequently asked [questions]",
    items: [
      {
        q: "Who can donate blood?",
        a: "Most healthy adults aged 18 to 60 who weigh at least 50 kg can donate. The eligibility check gives you a quick answer.",
      },
      {
        q: "How often can I donate?",
        a: "Leave at least 3 months (4 months for women) between two whole-blood donations, so your body can fully rebuild its red cells.",
      },
      {
        q: "Is donating safe?",
        a: "Yes. Every donor gets a new sterile, single-use needle, and a medical check is done before you donate.",
      },
      {
        q: "How long does a donation take?",
        a: "About 45 minutes in total, of which the donation itself takes around 10 minutes. Have a meal and water before you come.",
      },
      {
        q: "How do I know a mobile van is official?",
        a: "Every official van shows a code such as BB-MU-014. Enter it on the Verify a van page before you donate.",
      },
      {
        q: "Will you send me many messages?",
        a: "No. We message you only when your blood group is needed and only on the channel you chose. You can stop messages at any time.",
      },
    ],
  },
} as const;
