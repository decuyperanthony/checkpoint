import { Schema } from "effect";

import { ItemContent, ItemId, UpdateItemPayload, type Item } from "@/contract/schemas/Item";
import { Position } from "@/contract/schemas/Position";
import { SectionId } from "@/contract/schemas/Section";
import { movedItems } from "@/features/items/model/moveItem";

// Every change the board makes to its items. A pending one is shown before the API answers.
export const ItemChange = Schema.Union([
  Schema.TaggedStruct("create", { id: ItemId, sectionId: SectionId, content: ItemContent }),
  Schema.TaggedStruct("update", { id: ItemId, changes: UpdateItemPayload }),
  Schema.TaggedStruct("remove", { id: ItemId }),
  Schema.TaggedStruct("move", { id: ItemId, sectionId: SectionId, position: Position }),
]);
export type ItemChange = typeof ItemChange.Type;

export const isItemChange = Schema.is(ItemChange);

// The items once `change` is made: what the server will answer, shown before it does.
export const applyItemChange = (items: ReadonlyArray<Item>, change: ItemChange): ReadonlyArray<Item> => {
  switch (change._tag) {
    case "create": {
      // A creation sent again may already be confirmed.
      if (items.some((item) => item.id === change.id)) return items;
      const position = items.filter((item) => item.sectionId === change.sectionId).length;
      return [...items, { id: change.id, sectionId: change.sectionId, content: change.content, done: false, position }];
    }
    case "update":
      return items.map((item) => (item.id === change.id ? { ...item, ...change.changes } : item));
    case "remove":
      return items.filter((item) => item.id !== change.id);
    case "move":
      return movedItems(items, change);
  }
};
