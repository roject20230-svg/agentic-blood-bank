/**
 * Arabic UI strings (/ar, right-to-left, Modern Standard Arabic).
 * Each module is typed against its English twin, and the assembled object
 * against `Dictionary`, so the build fails if any key is missing.
 */
import { admin } from "./ar/admin";
import { agents } from "./ar/agents";
import { auth } from "./ar/auth";
import { common } from "./ar/common";
import { dashboard } from "./ar/dashboard";
import { donor } from "./ar/donor";
import { donorPortal } from "./ar/donorPortal";
import { donorSelf } from "./ar/donorSelf";
import { eligibility } from "./ar/eligibility";
import { guide } from "./ar/guide";
import { home } from "./ar/home";
import { hospital } from "./ar/hospital";
import { lab } from "./ar/lab";
import { places } from "./ar/places";
import { privacy } from "./ar/privacy";
import { staff } from "./ar/staff";
import { styleGuide } from "./ar/styleGuide";
import { teamAccess } from "./ar/teamAccess";
import { urgent } from "./ar/urgent";
import { van } from "./ar/van";
import type { Dictionary } from "./types";

export const ar: Dictionary = {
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
};
