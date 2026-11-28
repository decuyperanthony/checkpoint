import { Schema } from "effect";

import { Position } from "@/contract/schemas/Position";
import { SectionId, SectionTitle, type Section } from "@/contract/schemas/Section";
import { movedSections } from "@/features/sections/model/moveSection";

// Every change the board makes to its sections. A pending one is shown before the API answers.
export const SectionChange = Schema.Union([
  Schema.TaggedStruct("create", { id: SectionId, title: SectionTitle }),
  Schema.TaggedStruct("rename", { id: SectionId, title: SectionTitle }),
  Schema.TaggedStruct("remove", { id: SectionId }),
  Schema.TaggedStruct("move", { id: SectionId, position: Position }),
]);
export type SectionChange = typeof SectionChange.Type;

export const isSectionChange = Schema.is(SectionChange);

// The sections once `change` is made: what the server will answer, shown before it does.
export const applySectionChange = (sections: ReadonlyArray<Section>, change: SectionChange): ReadonlyArray<Section> => {
  switch (change._tag) {
    case "create":
      // A creation sent again may already be confirmed.
      if (sections.some((section) => section.id === change.id)) return sections;
      return [...sections, { id: change.id, title: change.title, position: sections.length }];
    case "rename":
      return sections.map((section) => (section.id === change.id ? { ...section, title: change.title } : section));
    case "remove":
      return sections.filter((section) => section.id !== change.id);
    case "move":
      return movedSections(sections, change);
  }
};
