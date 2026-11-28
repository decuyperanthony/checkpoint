import { useMutation, useMutationState, useQueryClient, type QueryKey } from "@tanstack/react-query";

// How a confirmed change is written into its list: from what the API answered, before refetching.
export type Confirm<T> = (list: ReadonlyArray<T>) => ReadonlyArray<T>;

// One queue for every change to the board: the API receives them in the order they were made, so a
// change to a line or a station just added waits until the server has it. The screen does not
// wait: it shows each change as soon as it is made (`usePendingChanges`).
const boardScope = { id: "board" };

// The mutation behind every change to the list cached under `queryKey`. Its variables are the
// change itself, which `usePendingChanges` reads back to show it before the API answers.
// - `send` calls the API and says how its answer goes into the list.
// - The cache only ever holds what the server confirmed: a failed change simply stops being
//   pending, so it disappears from the screen on its own, without a snapshot to restore, and
//   whatever else is pending stays shown. The error toast says why.
// - Once the last pending change on the list settles, it and `alsoRefetch` are refetched.
export const useBoardMutation = <T, C>({
  queryKey,
  send,
  alsoRefetch = [],
}: {
  queryKey: QueryKey;
  send: (change: C) => Promise<Confirm<T>>;
  alsoRefetch?: ReadonlyArray<QueryKey>;
}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKey,
    scope: boardScope,
    mutationFn: send,
    // A refetch already in flight would answer the list as it was before this change.
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    // Written while the change is still pending, so that it never shows neither pending nor confirmed.
    onSuccess: (confirm) =>
      queryClient.setQueryData<ReadonlyArray<T>>(queryKey, (list) => (list === undefined ? list : confirm(list))),
    onSettled: () => {
      // The mutation settling is still counted as pending here.
      if (queryClient.isMutating({ mutationKey: queryKey }) > 1) return;
      return Promise.all([queryKey, ...alsoRefetch].map((key) => queryClient.invalidateQueries({ queryKey: key })));
    },
  });
};

// The changes to the list under `queryKey` that the API has not confirmed yet, oldest first: the
// screen applies them on top of the cached list. `isChange` tells them from other variables.
export const usePendingChanges = <C>(queryKey: QueryKey, isChange: (variables: unknown) => variables is C) =>
  useMutationState({
    filters: { mutationKey: queryKey, status: "pending" },
    select: (mutation) => mutation.state.variables,
  }).filter(isChange);
