"use client";

import type { Section } from "@/contract/schemas/Section";
import { useItems } from "@/features/items/api/items";
import { stationsOf } from "@/features/items/model/stationOrder";
import { ItemRow } from "@/features/items/ui/ItemRow";
import { NewItemForm } from "@/features/items/ui/NewItemForm";
import { Reorder } from "@/shared/ui/Reorder";
import { Shuffle } from "@/shared/ui/Shuffle";
import type { Leg } from "@/shared/ui/Row";
import type { LineColor } from "@/shared/ui/tokens";

type ItemListProps = {
  section: Pick<Section, "id" | "title">;
  color: LineColor;
};

// The leg leaving a station is travelled once it is checked, so it arrives travelled at the next.
const legAfter = (item: { done: boolean } | undefined): Leg =>
  item === undefined ? "ahead" : item.done ? "travelled" : "ahead";

export const ItemList = ({ section, color }: ItemListProps) => {
  const { data: items } = useItems();

  // Unchecked stations first: checking one sends it down after them, sliding.
  const stations = stationsOf(items, section.id);
  const checked = stations
    .filter((item) => item.done)
    .map((item) => item.id)
    .join();

  return (
    <Reorder.List kind="station" id={section.id} ids={stations.map((item) => item.id)}>
      <Shuffle slideWhen={checked}>
        {stations.map((item, index) => (
          <Shuffle.Row key={item.id} id={item.id}>
            <ItemRow
              item={item}
              sectionTitle={section.title}
              color={color}
              arriving={index === 0 ? "ahead" : legAfter(stations[index - 1])}
            />
          </Shuffle.Row>
        ))}
      </Shuffle>
      <NewItemForm section={section} color={color} arriving={legAfter(stations.at(-1))} />
    </Reorder.List>
  );
};
