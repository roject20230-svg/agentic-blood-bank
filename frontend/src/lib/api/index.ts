/** Public surface of the API layer: the client, its error type and token store. */
export { apiClient, refreshTokens, type RequestOptions } from "./client";
export { ApiError, type ApiErrorBody } from "./errors";
export { tokenStore, type TokenPair } from "./tokens";
export type { Paginated } from "./paginated";
