import { Effect, Layer, Ref } from "effect";

import { ItemRepository } from "./ItemRepository";
import { findById, insertNew, lastPosition, removeById, sortByPosition, updateById } from "./memory";
import { MemoryStore } from "./MemoryStore";

// In-memory implementation for tests: same contract as the Drizzle one, no database.
export const ItemRepositoryMemory = Layer.effect(
  ItemRepository,
  Effect.gen(function* () {
    const store = yield* MemoryStore;
    const items = Ref.get(store).pipe(Effect.map((tables) => tables.items));

    return ItemRepository.of({
      list: items.pipe(Effect.map(sortByPosition)),
      lastPosition: (sectionId) =>
        items.pipe(Effect.map((all) => lastPosition(all.filter((item) => item.sectionId === sectionId)))),
      find: (id) => items.pipe(Effect.map((all) => findById(all, id))),
      insert: (draft) =>
        Ref.modify(store, (tables) => {
          const [created, rows] = insertNew(tables.items, { ...draft, done: false });
          return [created, { ...tables, items: rows }];
        }),
      update: ({ id, changes }) =>
        Ref.modify(store, (tables) => {
          const [updated, rows] = updateById(tables.items, id, (item) => ({ ...item, ...changes }));
          return [updated, { ...tables, items: rows }];
        }),
      arrange: ({ sectionId, ids }) =>
        Ref.update(store, (tables) => ({
          ...tables,
          items: tables.items.map((item) =>
            ids.includes(item.id) ? { ...item, sectionId, position: ids.indexOf(item.id) } : item,
          ),
        })),
      delete: (id) =>
        Ref.modify(store, (tables) => {
          const [deleted, rows] = removeById(tables.items, id);
          return [deleted, { ...tables, items: rows }];
        }),
    });
  }),
);
