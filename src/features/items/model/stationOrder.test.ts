import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Item } from "@/contract/schemas/Item";

import { stationsOf, storedPosition } from "./stationOrder";

const courses = "6f1c2a52-6a35-4d7e-9b51-0b8f0f1c9f3a";
const work = "0d7f6a3e-4b8c-4c55-8f0e-2a1b3c4d5e6f";

// Stored order: Lait, Pain (checked), Oeufs, Beurre (checked); Rapport on another line.
const items = [
  ["Lait", courses, false, 0],
  ["Pain", courses, true, 1],
  ["Oeufs", courses, false, 2],
  ["Beurre", courses, true, 3],
  ["Rapport", work, false, 0],
].map(([content, sectionId, done, position], index) =>
  Schema.decodeUnknownSync(Item)({
    id: `00000000-0000-4000-8000-00000000000${index}`,
    sectionId,
    content,
    done,
    position,
  }),
);

const byContent = (content: string) => {
  const found = items.find((item) => item.content === content);
  if (found === undefined) throw new Error(`No station ${content}`);
  return found;
};
const contents = (list: ReadonlyArray<Item>) => list.map((item) => item.content);

describe("stationsOf", () => {
  it("shows the unchecked stations of a line first, then the checked ones, each in stored order", () => {
    expect(contents(stationsOf(items, byContent("Lait").sectionId))).toEqual(["Lait", "Oeufs", "Pain", "Beurre"]);
  });
});

// Where `content` is stored when dropped at `index` among the stations shown on the line of `onLineOf`.
const position = (content: string, onLineOf: string, index: number) =>
  storedPosition(items, { id: byContent(content).id, sectionId: byContent(onLineOf).sectionId, index });

describe("storedPosition", () => {
  it("puts a station just before the one shown where it lands, in stored order", () => {
    // Shown without Oeufs: Lait, Pain, Beurre; landing at 0 is before Lait.
    expect(position("Oeufs", "Lait", 0)).toBe(0);
    // Shown without Beurre: Lait, Oeufs, Pain; landing at 2 is before Pain, which is stored at 1.
    expect(position("Beurre", "Lait", 2)).toBe(1);
  });

  it("keeps an unchecked station among the unchecked: landing past them is after the last one", () => {
    // Shown without Lait: Oeufs, Pain, Beurre; landing at 1 or 3 is after Oeufs, stored at 2 of
    // Pain, Oeufs, Beurre.
    expect(position("Lait", "Lait", 1)).toBe(2);
    expect(position("Lait", "Lait", 3)).toBe(2);
  });

  it("keeps a checked station among the checked: landing before them is before the first one", () => {
    // Shown without Beurre: Lait, Oeufs, Pain; landing at 0 is before Pain.
    expect(position("Beurre", "Lait", 0)).toBe(1);
  });

  it("puts a station on another line within its group there", () => {
    // Courses shown: Lait, Oeufs, Pain, Beurre; Rapport is unchecked: landing at 4 is after Oeufs.
    expect(position("Rapport", "Lait", 4)).toBe(3);
    expect(position("Rapport", "Lait", 0)).toBe(0);
  });
});
