/** In-app notification (GET /api/notifications/). */
import type { Localized } from "@/i18n";

export interface AppNotification {
  id: number;
  kind: string;
  title: Localized;
  body: Localized;
  /** Frontend path without the language, e.g. "/dashboard/staff/urgent". */
  link: string;
  read: boolean;
  created_at: string;
}
