/**
 * Every public URL in one table. Segments are the same in both languages
 * (/en/where-to-donate, /ar/where-to-donate) so the language switch only
 * swaps the first segment. Screen ids (S-xx) refer to the Figma file.
 */
import { useCallback } from "react";
import { useI18n, type Lang } from "@/i18n";

export const ROUTES = {
  home: "", // S-01
  eligibility: "can-i-donate", // S-02
  donorSignup: "become-a-donor", // S-03
  createAccount: "create-account", // S-04e choose: donor sign-up or a team/hospital account request
  login: "login", // S-04 donor login
  staffLogin: "staff/login", // S-04b medical team login (blood bank staff, lab, admin)
  hospitalLogin: "hospital/login", // S-04c hospital login (hospital requesters)
  adminLogin: "admin/login", // S-04f administrators only
  teamAccess: "team/request-access", // S-04d request a team account (FR-02b)
  forgotPassword: "forgot-password", // S-05
  resetPassword: "reset-password", // S-05 (link from the email)
  whereToDonate: "where-to-donate", // S-06
  verifyVan: "verify-a-van", // S-07
  urgentRequest: "urgent-request", // S-08
  urgentStatus: "urgent-request/status", // S-09
  privacy: "privacy", // S-90
  styleGuide: "_ui", // hidden living style guide
} as const;

export type RouteKey = keyof typeof ROUTES;

/**
 * Build a full path for a route in a language.
 * @example pathTo("ar", "verifyVan") === "/ar/verify-a-van"
 */
export function pathTo(lang: Lang, key: RouteKey): string {
  const segment = ROUTES[key];
  return segment ? `/${lang}/${segment}` : `/${lang}`;
}

/** Hook version bound to the current language: `const to = useRoutePath(); to("login")`. */
export function useRoutePath(): (key: RouteKey) => string {
  const { lang } = useI18n();
  return useCallback((key: RouteKey) => pathTo(lang, key), [lang]);
}
