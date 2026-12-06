/** DRF page shape returned by every list endpoint (see apps/core/pagination.py). */
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
