/** S-90 Privacy & policies: English text. Keep section ids in sync with ar.ts. */
import type { PolicyContent } from "./types";

export const policyEn: PolicyContent = {
  updated: "2026-12-05",
  sections: [
    {
      id: "what-we-collect",
      title: "What we collect",
      paragraphs: ["We collect only what we need to run a safe blood service:"],
      bullets: [
        "Donors: name, national ID, mobile number, optional email, sex, governorate, blood group, donation history and your contact choices.",
        "Hospital staff: name, hospital, work phone, and the requests you send (with a hospital file number, never a patient name).",
        "Everyone: basic technical logs (time, page, error) to keep the service secure.",
      ],
    },
    {
      id: "why",
      title: "Why we use it",
      paragraphs: [
        "To check that donating is safe for you, to match blood to patients, to tell you when your blood group is needed, and to keep a medical audit trail that the law requires.",
        "We never sell your data and never use it for advertising.",
      ],
    },
    {
      id: "national-id",
      title: "Your national ID",
      paragraphs: [
        "Your national ID makes sure each person is registered only once. It is stored encrypted. Staff screens show only its last 4 digits, and it never appears in lists or exports.",
      ],
    },
    {
      id: "messages",
      title: "Messages and your consent",
      paragraphs: [
        "We message you only if you agreed, only on the channel you chose (WhatsApp or email), and only when your blood group is needed or about a donation you booked.",
        "You can stop at any time: reply STOP on WhatsApp, use the link in any email, or change it in your account.",
      ],
    },
    {
      id: "ai",
      title: "Our AI assistant",
      paragraphs: [
        "An AI agent helps staff forecast shortages and prepare donor outreach lists. It only suggests: a staff member reviews and approves every message and every urgent alert before it is sent.",
        "Personal data is never sent to external AI services. Only anonymous or synthetic data is used with them.",
      ],
    },
    {
      id: "who-sees",
      title: "Who can see what",
      paragraphs: ["Access depends on your role, and every important action is recorded in an audit log:"],
      bullets: [
        "Donors see their own profile and history.",
        "Blood bank staff see what they need to organise donations and stock.",
        "Lab technicians see test results, not contact details.",
        "Hospital staff see only their own hospital's requests.",
      ],
    },
    {
      id: "retention",
      title: "How long we keep it",
      paragraphs: [
        "Medical donation records are kept for the period the health regulations require. If you close your account, your contact details are removed and you will no longer receive messages.",
      ],
    },
    {
      id: "rights",
      title: "Your rights",
      paragraphs: [
        "You can ask to see the data we hold about you, correct it, or close your account. Contact the blood bank centre and we will answer within 30 days.",
      ],
    },
    {
      id: "storage",
      title: "Cookies and storage",
      paragraphs: [
        "We do not use advertising or tracking cookies. Your browser stores only your language choice and, when you log in, your session so you stay signed in.",
      ],
    },
  ],
};
