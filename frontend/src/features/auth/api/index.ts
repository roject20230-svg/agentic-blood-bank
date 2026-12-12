/**
 * Auth API.
 * http: POST /api/auth/login/ and /api/auth/logout/ exist since Phase 1;
 *       POST /api/auth/password-reset/ and /confirm/ since Phase 3.
 * mock: demo accounts from src/mocks/accounts.ts.
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockError, mockRespond } from "@/lib/mock";
import { DEMO_PASSWORD, MOCK_USERS } from "@/mocks/accounts";
import { portalOf, type LoginResponse, type LoginStart, type Portal } from "../types";

export interface AuthApi {
  /** `portal`: the login page used ("donor" or "staff"); the wrong one is refused neutrally. */
  login: (username: string, password: string, portal: Portal) => Promise<LoginStart>;
  /** FR-01b second step: the 6-digit code from the authenticator app. */
  loginMfa: (mfaToken: string, code: string) => Promise<LoginResponse>;
  logout: (refresh: string) => Promise<void>;
  /** Always resolves (even for unknown emails) so accounts cannot be discovered. */
  requestPasswordReset: (email: string) => Promise<void>;
  /** Set a new password from the emailed link; rejects with "invalid_reset_link". */
  confirmPasswordReset: (uid: string, token: string, password: string) => Promise<void>;
}

const http: AuthApi = {
  login: (username, password, portal) =>
    apiClient.post<LoginStart>("/auth/login/", { username, password, portal }, { auth: false }),
  loginMfa: (mfa_token, code) => apiClient.post<LoginResponse>("/auth/login/mfa/", { mfa_token, code }, { auth: false }),
  logout: (refresh) => apiClient.post<void>("/auth/logout/", { refresh }),
  requestPasswordReset: (email) => apiClient.post<void>("/auth/password-reset/", { email }, { auth: false }),
  confirmPasswordReset: (uid, token, password) =>
    apiClient.post<void>("/auth/password-reset/confirm/", { uid, token, password }, { auth: false }),
};

const mock: AuthApi = {
  login: (username, password, portal) =>
    mockRespond(() => {
      const user = MOCK_USERS.find((u) => u.username === username.trim().toLowerCase());
      // Same neutral error as the API for the wrong login page.
      if (!user || password !== DEMO_PASSWORD || portalOf(user.role) !== portal) {
        throw mockError(401, "invalid_credentials", "Username or password is incorrect.");
      }
      return { access: `mock-access-${user.id}`, refresh: `mock-refresh-${user.id}`, user };
    }, 600),
  // Mock accounts are demo accounts: they never get the second step.
  loginMfa: () => mockRespond(() => {
    throw mockError(401, "mfa_expired", "This login step expired. Log in again.");
  }, 300),
  logout: () => mockRespond(() => undefined, 200),
  requestPasswordReset: () => mockRespond(() => undefined, 600),
  confirmPasswordReset: (_uid, token) =>
    mockRespond(() => {
      if (token === "expired") throw mockError(400, "invalid_reset_link", "This reset link is invalid.");
    }, 600),
};

export const authApi: AuthApi = env.useMocks ? mock : http;
