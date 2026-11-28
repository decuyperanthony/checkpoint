import { Context, Effect, Layer, Option } from "effect";

import { IdTaken } from "@/contract/errors/IdTaken";
import { SectionNotFound } from "@/contract/errors/SectionNotFound";
import { placeAt } from "@/contract/ordering";
import type { Section, SectionId } from "@/contract/schemas/Section";
import { SectionRepository } from "@/server/repositories/SectionRepository";
import { nextPosition } from "@/server/services/positions";

const notFound = (id: SectionId) => Effect.fromOption(() => new SectionNotFound({ id }));

// The service's shape is inferred from `make`. Each operation has a span named after it, in
// traces and in error stack traces (`Effect.fn` for functions, `withSpan` for `list`).
export class SectionService extends Context.Service<SectionService>()("checkpoint/SectionService", {
  make: Effect.gen(function* () {
    const repository = yield* SectionRepository;

    return {
      list: repository.list.pipe(Effect.withSpan("SectionService.list")),

      // New sections go last. Sending the same creation again (a retry after a lost answer)
      // creates nothing and answers the section the first one created.
      create: Effect.fn("SectionService.create")(function* ({ id, title }: Pick<Section, "id" | "title">) {
        const position = nextPosition(yield* repository.lastPosition);
        const inserted = yield* repository.insert({ id, title, position });
        if (Option.isSome(inserted)) return inserted.value;
        const existing = yield* repository.find(id);
        if (Option.isSome(existing) && existing.value.title === title) return existing.value;
        return yield* new IdTaken({ id });
      }),

      rename: Effect.fn("SectionService.rename")(function* ({ id, title }: Pick<Section, "id" | "title">) {
        return yield* repository.update({ id, changes: { title } }).pipe(Effect.flatMap(notFound(id)));
      }),

      // Answers the sections in their new order. `position` past the end means last.
      move: Effect.fn("SectionService.move")(function* ({ id, position }: Pick<Section, "id" | "position">) {
        const before = (yield* repository.list).map((section) => section.id);
        if (!before.includes(id)) return yield* new SectionNotFound({ id });
        yield* repository.arrange(placeAt({ list: before, item: id, index: position }));
        return yield* repository.list;
      }),

      remove: Effect.fn("SectionService.remove")(function* (id: SectionId) {
        yield* repository.delete(id).pipe(Effect.flatMap(notFound(id)));
      }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
