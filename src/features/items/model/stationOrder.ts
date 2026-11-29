import type { Item } from "@/contract/schemas/Item";

// The order stations are stored in.
const byPosition = (items: ReadonlyArray<Item>) => items.toSorted((a, b) => a.position - b.position);

// The stations of a line as shown: unchecked first, then checked, each in their stored order. The
// stored order is never changed by checking, so an unchecked station goes back where it was.
export const stationsOf = (items: ReadonlyArray<Item>, sectionId: Item["sectionId"]) => {
  const stations = byPosition(items.filter((item) => item.sectionId === sectionId));
  return [...stations.filter((item) => !item.done), ...stations.filter((item) => item.done)];
};

// A drop says where the station lands among the stations as shown; the API takes a stored position.
// The station stays in its group (unchecked or checked): landing past its group means at its end,
// before it means at its start. It is stored just before the next station of its group as shown,
// or just after the last one.
export const storedPosition = (
  items: ReadonlyArray<Item>,
  { id, sectionId, index }: { id: Item["id"]; sectionId: Item["sectionId"]; index: number },
) => {
  const moved = items.find((item) => item.id === id);
  const others = items.filter((item) => item.id !== id);
  const stored = byPosition(others.filter((item) => item.sectionId === sectionId));
  const shown = stationsOf(others, sectionId);
  const done = moved?.done ?? false;
  const group = shown.filter((item) => item.done === done);
  const before = done ? shown.length - group.length : 0;
  const at = Math.min(Math.max(index - before, 0), group.length);

  const next = group.at(at);
  if (next !== undefined && at < group.length) return stored.indexOf(next);
  const previous = group.at(at - 1);
  if (previous !== undefined && at > 0) return stored.indexOf(previous) + 1;
  // Alone in its group: wherever it goes, it shows the same.
  return done ? stored.length : 0;
};
