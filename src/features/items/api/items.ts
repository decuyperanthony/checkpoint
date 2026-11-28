import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Schema } from "effect";

import { ItemId, type Item, type UpdateItemPayload } from "@/contract/schemas/Item";
import type { SectionId } from "@/contract/schemas/Section";
import { applyItemChange, isItemChange, type ItemChange } from "@/features/items/model/itemChange";
import { callApi } from "@/shared/lib/api";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useBoardMutation, usePendingChanges, type Confirm } from "@/shared/lib/useBoardMutation";

const itemsQuery = {
  queryKey: queryKeys.items,
  queryFn: ({ signal }: { signal: AbortSignal }) => callApi((api) => api.items.list(), { signal }),
};

// One list for the whole board: each section filters it, so the board loads in two requests.
// Changes the API has not confirmed yet are shown as made: the station, the legs around it and its
// line's progress all change together.
export const useItems = () => {
  const { data } = useSuspenseQuery(itemsQuery);
  const pending = usePendingChanges(queryKeys.items, isItemChange);
  return { data: pending.reduce(applyItemChange, data) };
};

// Starts loading items with the sections, so that the first section's items never suspend
// the whole board (which would remount it and lose keyboard focus).
export const usePrefetchItems = () => usePrefetchQuery(itemsQuery);

const replaceItem =
  (answered: Item): Confirm<Item> =>
  (items) =>
    items.some((item) => item.id === answered.id)
      ? items.map((item) => (item.id === answered.id ? answered : item))
      : [...items, answered];

const send = async (change: ItemChange): Promise<Confirm<Item>> => {
  switch (change._tag) {
    case "create":
      return replaceItem(
        await callApi((api) =>
          api.items.create({ params: { id: change.sectionId }, payload: { id: change.id, content: change.content } }),
        ),
      );
    case "update":
      return replaceItem(
        await callApi((api) => api.items.update({ params: { id: change.id }, payload: change.changes })),
      );
    case "remove":
      await callApi((api) => api.items.remove({ params: { id: change.id } }));
      return (items) => items.filter((item) => item.id !== change.id);
    case "move": {
      const moved = await callApi((api) =>
        api.items.move({
          params: { id: change.id },
          payload: { sectionId: change.sectionId, position: change.position },
        }),
      );
      return () => moved;
    }
  }
};

const useItemMutation = () => useBoardMutation({ queryKey: queryKeys.items, send });

type MutateOptions = Parameters<ReturnType<typeof useItemMutation>["mutate"]>[1];

// The id is chosen here: the new station can be checked, edited, moved or removed at once, the
// change waiting in the queue until the API has created it.
export const useCreateItem = () => {
  const { mutate } = useItemMutation();
  return {
    mutate: ({ sectionId, content }: { sectionId: SectionId; content: Item["content"] }, options?: MutateOptions) =>
      mutate({ _tag: "create", id: Schema.decodeSync(ItemId)(crypto.randomUUID()), sectionId, content }, options),
  };
};

export const useUpdateItem = () => {
  const { mutate } = useItemMutation();
  return {
    mutate: ({ id, changes }: { id: Item["id"]; changes: UpdateItemPayload }, options?: MutateOptions) =>
      mutate({ _tag: "update", id, changes }, options),
  };
};

export const useCheckItem = () => {
  const { mutate } = useItemMutation();
  return {
    mutate: ({ id, done }: Pick<Item, "id" | "done">, options?: MutateOptions) =>
      mutate({ _tag: "update", id, changes: { done } }, options),
  };
};

export const useRemoveItem = () => {
  const { mutate } = useItemMutation();
  return { mutate: (id: Item["id"], options?: MutateOptions) => mutate({ _tag: "remove", id }, options) };
};

// The item may change line.
export const useMoveItem = () => {
  const { mutate } = useItemMutation();
  return {
    mutate: ({ id, sectionId, position }: Pick<Item, "id" | "sectionId" | "position">, options?: MutateOptions) =>
      mutate({ _tag: "move", id, sectionId, position }, options),
  };
};
