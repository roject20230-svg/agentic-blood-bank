/**
 * MOCK DATA (synthetic): demo accounts for each role, used only when
 * VITE_USE_MOCKS is on. Never real people.
 */
import type { SessionUser } from "@/features/auth/types";

/** One shared demo password (meets the real password policy). */
export const DEMO_PASSWORD = "Demo-2026-pass";

export const MOCK_USERS: readonly SessionUser[] = [
  { id: 1, username: "donor", first_name: "Omar", last_name: "Hassan", email: "donor@example.com", phone: "01000000001", role: "donor", preferred_language: "ar" },
  { id: 2, username: "staff", first_name: "Salma", last_name: "Fathy", email: "staff@example.com", phone: "01000000002", role: "staff", preferred_language: "ar" },
  { id: 3, username: "lab", first_name: "Karim", last_name: "Nabil", email: "lab@example.com", phone: "01000000003", role: "lab", preferred_language: "en" },
  { id: 4, username: "hospital", first_name: "Nour", last_name: "Adel", email: "hospital@example.com", phone: "01000000004", role: "requester", preferred_language: "ar" },
  { id: 5, username: "admin", first_name: "Admin", last_name: "", email: "admin@example.com", phone: "01000000005", role: "admin", preferred_language: "en" },
];
