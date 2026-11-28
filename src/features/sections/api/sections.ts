import { useSuspenseQuery } from "@tanstack/react-query";
import { Schema } from "effect";

import { SectionId, type Section } from "@/contract/schemas/Section";
import { applySectionChange, isSectionChange, type SectionChange } from "@/features/sections/model/sectionChange";
import { callApi } from "@/shared/lib/api";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useBoardMutation, usePendingChanges, type Confirm } from "@/shared/lib/useBoardMutation";

// Changes the API has not confirmed yet are shown as made.
export const useSections = () => {
  const { data } = useSuspenseQuery({
    queryKey: queryKeys.sections,
    queryFn: ({ signal }) => callApi((api) => api.sections.list(), { signal }),
  });
  const pending = usePendingChanges(queryKeys.sections, isSectionChange);
  return { data: pending.reduce(applySectionChange, data) };
};

const replaceSection =
  (answered: Section): Confirm<Section> =>
  (sections) =>
    sections.some((section) => section.id === answered.id)
      ? sections.map((section) => (section.id === answered.id ? answered : section))
      : [...sections, answered];

const send = async (change: SectionChange): Promise<Confirm<Section>> => {
  switch (change._tag) {
    case "create":
      return replaceSection(
        await callApi((api) => api.sections.create({ payload: { id: change.id, title: change.title } })),
      );
    case "rename":
      return replaceSection(
        await callApi((api) => api.sections.rename({ params: { id: change.id }, payload: { title: change.title } })),
      );
    case "remove":
      await callApi((api) => api.sections.remove({ params: { id: change.id } }));
      return (sections) => sections.filter((section) => section.id !== change.id);
    case "move": {
      const moved = await callApi((api) =>
        api.sections.move({ params: { id: change.id }, payload: { position: change.position } }),
      );
      return () => moved;
    }
  }
};

// Removing a section also removes its items server-side: the items are refetched too.
const useSectionMutation = () =>
  useBoardMutation({ queryKey: queryKeys.sections, send, alsoRefetch: [queryKeys.items] });

type MutateOptions = Parameters<ReturnType<typeof useSectionMutation>["mutate"]>[1];

// The id is chosen here: stations can be added to the new line, and it can be renamed, moved or
// removed at once, each change waiting in the queue until the API has created it.
export const useCreateSection = () => {
  const { mutate } = useSectionMutation();
  return {
    mutate: (title: Section["title"], options?: MutateOptions) =>
      mutate({ _tag: "create", id: Schema.decodeSync(SectionId)(crypto.randomUUID()), title }, options),
  };
};

export const useRenameSection = () => {
  const { mutate } = useSectionMutation();
  return {
    mutate: ({ id, title }: Pick<Section, "id" | "title">, options?: MutateOptions) =>
      mutate({ _tag: "rename", id, title }, options),
  };
};

export const useRemoveSection = () => {
  const { mutate } = useSectionMutation();
  return { mutate: (id: Section["id"], options?: MutateOptions) => mutate({ _tag: "remove", id }, options) };
};

export const useMoveSection = () => {
  const { mutate } = useSectionMutation();
  return {
    mutate: ({ id, position }: Pick<Section, "id" | "position">, options?: MutateOptions) =>
      mutate({ _tag: "move", id, position }, options),
  };
};
