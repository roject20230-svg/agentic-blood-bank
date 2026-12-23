/**
 * English UI strings (/en, left-to-right). This object is the reference
 * shape: ar.ts must contain exactly the same keys. One module per screen
 * keeps each file short; this file only assembles them.
 */
import { admin } from "./en/admin";
import { agents } from "./en/agents";
import { auth } from "./en/auth";
import { common } from "./en/common";
import { dashboard } from "./en/dashboard";
import { donor } from "./en/donor";
import { donorPortal } from "./en/donorPortal";
import { donorSelf } from "./en/donorSelf";
import { eligibility } from "./en/eligibility";
import { guide } from "./en/guide";
import { home } from "./en/home";
import { hospital } from "./en/hospital";
import { lab } from "./en/lab";
import { places } from "./en/places";
import { privacy } from "./en/privacy";
import { staff } from "./en/staff";
import { styleGuide } from "./en/styleGuide";
import { teamAccess } from "./en/teamAccess";
import { urgent } from "./en/urgent";
import { van } from "./en/van";

export const en = {
  ...common,
  home,
  eligibility,
  guide,
  donor,
  auth,
  places,
  van,
  urgent,
  privacy,
  dashboard,
  staff,
  hospital,
  donorPortal,
  donorSelf,
  lab,
  admin,
  agents,
  teamAccess,
  styleGuide,
} as const;
