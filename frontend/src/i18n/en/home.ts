/** English strings: S-01 Home. */
export const home = {
  eyebrow: "The official blood bank and its registered mobile units",
  heroTitle: "Your blood can save a life today",
  heroText:
    "Register as a donor, find a verified place near you, and get a message only when your blood group is needed.",
  primaryCta: "Become a donor",
  secondaryCta: "Can I donate?",
  trust: {
    tested: "Every unit is tested",
    official: "Official vans only",
    messages: "Messages only when needed",
  },
  heroImageAlt: "Red blood cells",
  needCard: {
    title: "Blood needed now",
    text: "These groups are running low this week.",
    cta: "Find a place to donate",
  },
  urgentCard: {
    title: "Hospital emergency?",
    text: "Hospital staff can send an urgent request. We verify it and alert matching donors.",
    cta: "Send an urgent request",
  },
  stats: {
    label: "Our work in numbers",
    donors: "Registered donors",
    units: "Units collected this year",
    mobileUnits: "Official mobile units",
    hospitals: "Partner hospitals",
  },
  how: {
    eyebrow: "How it works",
    title: "From a quick check to a saved life",
    lead: "Four simple steps. You stay in control of when and how we contact you.",
    steps: [
      { title: "Check you can donate", text: "Answer a few health questions. It takes about a minute." },
      { title: "Register once", text: "Create your donor account with your blood group and preferred channel." },
      { title: "Get a message when needed", text: "We message you only when your group is low near you." },
      { title: "Donate at an official place", text: "Visit our centre or a verified mobile van. Every unit is tested." },
    ],
  },
  places: {
    eyebrow: "Where to donate",
    title: "Donate near you this week",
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
    title: "Frequently asked questions",
    items: [
      {
        q: "Who can donate blood?",
        a: "Most healthy adults aged 18 to 60 who weigh at least 50 kg can donate. The eligibility check gives you a quick answer.",
      },
      {
        q: "How often can I donate?",
        a: "Leave at least 3 months between two whole-blood donations, so your body can fully rebuild its red cells.",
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
