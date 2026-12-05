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
import type { LoginResponse } from "../types";

export interface AuthApi {
  login: (username: string, password: string) => Promise<LoginResponse>;
  logout: (refresh: string) => Promise<void>;
  /** Always resolves (even for unknown emails) so accounts cannot be discovered. */
  requestPasswordReset: (email: string) => Promise<void>;
  /** Set a new password from the emailed link; rejects with "invalid_reset_link". */
  confirmPasswordReset: (uid: string, token: string, password: string) => Promise<void>;
}

const http: AuthApi = {
  login: (username, password) => apiClient.post<LoginResponse>("/auth/login/", { username, password }, { auth: false }),
  logout: (refresh) => apiClient.post<void>("/auth/logout/", { refresh }),
  requestPasswordReset: (email) => apiClient.post<void>("/auth/password-reset/", { email }, { auth: false }),
  confirmPasswordReset: (uid, token, password) =>
    apiClient.post<void>("/auth/password-reset/confirm/", { uid, token, password }, { auth: false }),
};

const mock: AuthApi = {
  login: (username, password) =>
    mockRespond(() => {
      const user = MOCK_USERS.find((u) => u.username === username.trim().toLowerCase());
      if (!user || password !== DEMO_PASSWORD) {
        throw mockError(401, "invalid_credentials", "Username or password is incorrect.");
      }
      return { access: `mock-access-${user.id}`, refresh: `mock-refresh-${user.id}`, user };
    }, 600),
  logout: () => mockRespond(() => undefined, 200),
  requestPasswordReset: () => mockRespond(() => undefined, 600),
  confirmPasswordReset: (_uid, token) =>
    mockRespond(() => {
      if (token === "expired") throw mockError(400, "invalid_reset_link", "This reset link is invalid.");
    }, 600),
};

export const authApi: AuthApi = env.useMocks ? mock : http;
