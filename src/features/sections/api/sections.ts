import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Schema } from "effect";

import type { Item } from "@/contract/schemas/Item";
import { SectionId, type Section } from "@/contract/schemas/Section";
import { movedSections } from "@/features/sections/model/moveSection";
import { callApi } from "@/shared/lib/api";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useOptimisticList } from "@/shared/lib/useOptimisticList";

export const useSections = () =>
  useSuspenseQuery({
    queryKey: queryKeys.sections,
    queryFn: ({ signal }) => callApi((api) => api.sections.list(), { signal }),
  });

// Every change below shows at once, before the API answers. A failure puts the list back and the
// error toast says why.

// The new line stands at the end under a temporary id until the API gives its own.
export const useCreateSection = () => {
  const optimistic = useOptimisticList<Section>(queryKeys.sections);
  return useMutation({
    mutationKey: queryKeys.sections,
    mutationFn: (title: Section["title"]) => callApi((api) => api.sections.create({ payload: { title } })),
    onMutate: async (title) => {
      const pendingId = Schema.decodeSync(SectionId)(crypto.randomUUID());
      const context = await optimistic.apply((sections) => [
        ...sections,
        { id: pendingId, title, position: sections.length },
      ]);
      return { ...context, pendingId };
    },
    onSuccess: (created, _variables, context) =>
      optimistic.replace((sections) =>
        sections.map((section) => (section.id === context.pendingId ? created : section)),
      ),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

export const useRenameSection = () => {
  const optimistic = useOptimisticList<Section>(queryKeys.sections);
  return useMutation({
    mutationKey: queryKeys.sections,
    mutationFn: ({ id, title }: Pick<Section, "id" | "title">) =>
      callApi((api) => api.sections.rename({ params: { id }, payload: { title } })),
    onMutate: ({ id, title }) =>
      optimistic.apply((sections) => sections.map((section) => (section.id === id ? { ...section, title } : section))),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

// The line leaves with its stations: the server removes both.
export const useRemoveSection = () => {
  const optimistic = useOptimisticList<Section>(queryKeys.sections, queryKeys.items);
  const optimisticItems = useOptimisticList<Item>(queryKeys.items);
  return useMutation({
    mutationKey: queryKeys.sections,
    mutationFn: (id: Section["id"]) => callApi((api) => api.sections.remove({ params: { id } })),
    onMutate: async (id) => {
      const sections = await optimistic.apply((list) => list.filter((section) => section.id !== id));
      const items = await optimisticItems.apply((list) => list.filter((item) => item.sectionId !== id));
      return {
        rollback: () => {
          sections.rollback();
          items.rollback();
        },
      };
    },
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};

export const useMoveSection = () => {
  const optimistic = useOptimisticList<Section>(queryKeys.sections);
  return useMutation({
    mutationKey: queryKeys.sections,
    mutationFn: ({ id, position }: Pick<Section, "id" | "position">) =>
      callApi((api) => api.sections.move({ params: { id }, payload: { position } })),
    onMutate: (move) => optimistic.apply((sections) => movedSections(sections, move)),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: optimistic.settle,
  });
};
