import { useQueryClient, type QueryKey } from "@tanstack/react-query";

// Shows a mutation on a cached list at once, before the API answers. Meant for a mutation whose
// `mutationKey` is `queryKey`:
//
//   onMutate: (variables) => optimistic.apply((list) => …),
//   onError: (_error, _variables, context) => context?.rollback(),
//   onSettled: optimistic.settle,
//
// A failure puts the list back (the error toast says why). Once the last pending mutation on the
// list settles, the list and `alsoRefetch` are refetched: refetching sooner, while another change
// is still on its way, would briefly show the list without it.
export const useOptimisticList = <T>(queryKey: QueryKey, ...alsoRefetch: ReadonlyArray<QueryKey>) => {
  const queryClient = useQueryClient();

  const apply = async (update: (list: ReadonlyArray<T>) => ReadonlyArray<T>) => {
    // A refetch already in flight would overwrite the change with the old list.
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<ReadonlyArray<T>>(queryKey);
    queryClient.setQueryData<ReadonlyArray<T>>(queryKey, (list) => (list === undefined ? list : update(list)));
    return { rollback: () => queryClient.setQueryData(queryKey, previous) };
  };

  // Puts the API's answer in the list in place of what `apply` showed, before the refetch.
  const replace = (update: (list: ReadonlyArray<T>) => ReadonlyArray<T>) =>
    queryClient.setQueryData<ReadonlyArray<T>>(queryKey, (list) => (list === undefined ? list : update(list)));

  const settle = () => {
    // The mutation settling is still counted as pending here.
    if (queryClient.isMutating({ mutationKey: queryKey }) > 1) return;
    return Promise.all([queryKey, ...alsoRefetch].map((key) => queryClient.invalidateQueries({ queryKey: key })));
  };

  return { apply, replace, settle };
};
