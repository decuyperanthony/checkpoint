import { Context, Effect, Layer, Option } from "effect";

import { IdTaken } from "@/contract/errors/IdTaken";
import { ItemNotFound } from "@/contract/errors/ItemNotFound";
import { SectionNotFound } from "@/contract/errors/SectionNotFound";
import { placeAt } from "@/contract/ordering";
import type { Item, ItemId } from "@/contract/schemas/Item";
import { ItemRepository, type ItemUpdate } from "@/server/repositories/ItemRepository";
import { SectionRepository } from "@/server/repositories/SectionRepository";
import { nextPosition } from "@/server/services/positions";

const notFound = (id: ItemId) => Effect.fromOption(() => new ItemNotFound({ id }));

// Same shape as SectionService: `make` inferred, one span per operation.
export class ItemService extends Context.Service<ItemService>()("checkpoint/ItemService", {
  make: Effect.gen(function* () {
    const items = yield* ItemRepository;
    const sections = yield* SectionRepository;

    return {
      list: items.list.pipe(Effect.withSpan("ItemService.list")),

      // New items go last in their section. Sending the same creation again (a retry after a lost
      // answer) creates nothing and answers the item the first one created.
      create: Effect.fn("ItemService.create")(function* ({
        id,
        sectionId,
        content,
      }: Pick<Item, "id" | "sectionId" | "content">) {
        if (!(yield* sections.exists(sectionId))) {
          return yield* new SectionNotFound({ id: sectionId });
        }
        const position = nextPosition(yield* items.lastPosition(sectionId));
        const inserted = yield* items.insert({ id, sectionId, content, position });
        if (Option.isSome(inserted)) return inserted.value;
        const existing = yield* items.find(id);
        if (Option.isSome(existing) && existing.value.sectionId === sectionId && existing.value.content === content) {
          return existing.value;
        }
        return yield* new IdTaken({ id });
      }),

      update: Effect.fn("ItemService.update")(function* ({ id, changes }: ItemUpdate) {
        return yield* items.update({ id, changes }).pipe(Effect.flatMap(notFound(id)));
      }),

      // The item goes to `position` among the items of `sectionId`, which may not be its own
      // section. Answers every item in its new order.
      move: Effect.fn("ItemService.move")(function* ({
        id,
        sectionId,
        position,
      }: Pick<Item, "id" | "sectionId" | "position">) {
        const all = yield* items.list;
        if (!all.some((item) => item.id === id)) return yield* new ItemNotFound({ id });
        if (!(yield* sections.exists(sectionId))) return yield* new SectionNotFound({ id: sectionId });
        const ids = all.filter((item) => item.sectionId === sectionId).map((item) => item.id);
        yield* items.arrange({ sectionId, ids: placeAt({ list: ids, item: id, index: position }) });
        return yield* items.list;
      }),

      remove: Effect.fn("ItemService.remove")(function* (id: ItemId) {
        yield* items.delete(id).pipe(Effect.flatMap(notFound(id)));
      }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
