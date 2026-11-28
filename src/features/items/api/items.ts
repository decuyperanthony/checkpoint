import { useMutation, usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Schema } from "effect";

import { ItemId, type Item, type UpdateItemPayload } from "@/contract/schemas/Item";
import type { SectionId } from "@/contract/schemas/Section";
import { movedItems } from "@/features/items/model/moveItem";
import { callApi } from "@/shared/lib/api";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useOptimisticList } from "@/shared/lib/useOptimisticList";

const itemsQuery = {
  queryKey: queryKeys.items,
  queryFn: ({ signal }: { signal: AbortSignal }) => callApi((api) => api.items.list(), { signal }),
};

// One list for the whole board: each section filters it, so the board loads in two requests.
export const useItems = () => useSuspenseQuery(itemsQuery);

// Starts loading items with the sections, so that the first section's items never suspend
// the whole board (which would remount it and lose keyboard focus).
export const usePrefetchItems = () => usePrefetchQuery(itemsQuery);

// Every change below shows at once in the shared list, before the API answers: the station, the
// legs around it and its line's progress all change together. A failure puts the list back and
// the error toast says why.

// The new station stands at the end of its line under a temporary id until the API gives its own.
export const useCreateItem = () => {
  const optimistic = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.items,
    mutationFn: ({ sectionId, content }: { sectionId: SectionId; content: Item["content"] }) =>
      callApi((api) => api.items.create({ params: { id: sectionId }, payload: { content } })),
    onMutate: async ({ sectionId, content }) => {
      const pendingId = Schema.decodeSync(ItemId)(crypto.randomUUID());
      const context = await optimistic.apply((items) => [
        ...items,
        {
          id: pendingId,
          sectionId,
          content,
          done: false,
          position: items.filter((item) => item.sectionId === sectionId).length,
        },
      ]);
      return { ...context, pendingId };
    },
    onSuccess: (created, _variables, context) =>
      optimistic.replace((items) => items.map((item) => (item.id === context.pendingId ? created : item))),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

export const useUpdateItem = () => {
  const optimistic = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.items,
    mutationFn: ({ id, changes }: { id: Item["id"]; changes: UpdateItemPayload }) =>
      callApi((api) => api.items.update({ params: { id }, payload: changes })),
    onMutate: ({ id, changes }) =>
      optimistic.apply((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item))),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

export const useCheckItem = () => {
  const optimistic = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.items,
    mutationFn: ({ id, done }: Pick<Item, "id" | "done">) =>
      callApi((api) => api.items.update({ params: { id }, payload: { done } })),
    onMutate: ({ id, done }) =>
      optimistic.apply((items) => items.map((item) => (item.id === id ? { ...item, done } : item))),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

export const useRemoveItem = () => {
  const optimistic = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.items,
    mutationFn: (id: Item["id"]) => callApi((api) => api.items.remove({ params: { id } })),
    onMutate: (id) => optimistic.apply((items) => items.filter((item) => item.id !== id)),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

// The item may change line.
export const useMoveItem = () => {
  const optimistic = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.items,
    mutationFn: ({ id, sectionId, position }: Pick<Item, "id" | "sectionId" | "position">) =>
      callApi((api) => api.items.move({ params: { id }, payload: { sectionId, position } })),
    onMutate: (move) => optimistic.apply((items) => movedItems(items, move)),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};
