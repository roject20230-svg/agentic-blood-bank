/** A mutation that refreshes the given lists (and the "Today" counts) when it succeeds. */
import { useMutation, useQueryClient, type MutationFunction } from "@tanstack/react-query";
import { staffKeys } from "./keys";

export function useStaffMutation<TData, TVariables>(
  mutationFn: MutationFunction<TData, TVariables>,
  invalidate: readonly (readonly string[])[],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([...invalidate, staffKeys.today].map((queryKey) => client.invalidateQueries({ queryKey: [...queryKey] }))),
  });
}
