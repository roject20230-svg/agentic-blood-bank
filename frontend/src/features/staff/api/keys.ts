/** Query keys of the staff dashboard. Mutations invalidate by these prefixes. */
export const staffKeys = {
  today: ["staff", "today"] as const,
  stock: ["staff", "stock"] as const,
  units: ["staff", "units"] as const,
  donors: ["staff", "donors"] as const,
  requests: ["staff", "requests"] as const,
  urgent: ["staff", "urgent"] as const,
  mobileUnits: ["staff", "mobile-units"] as const,
  visits: ["staff", "visits"] as const,
  reports: ["staff", "van-reports"] as const,
  outreach: ["staff", "outreach"] as const,
};
