"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

// How long a row takes to slide to its new place, and how it eases into it.
const slide: KeyframeAnimationOptions = { duration: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" };

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type RootProps = {
  // Rows slide to their new place only when this changes, for a reorder the user expects to see
  // happen (a station checked). Any other change, like a drop that already put the row where it
  // lands, moves them at once.
  slideWhen: string;
  children: ReactNode;
};

// Rows that slide to their new place when they change order, instead of jumping there:
//
//   <Shuffle slideWhen={checkedIds}>
//     {stations.map((station) => <Shuffle.Row key={station.id} id={station.id}>…</Shuffle.Row>)}
//   </Shuffle>
//
// Each row is measured after every render; when `slideWhen` has changed, a row that moved is drawn
// back where it was and animated to where it is (FLIP). No motion under `prefers-reduced-motion`.
const Root = ({ slideWhen, children }: RootProps) => {
  const container = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<string, number>());
  const slidWhen = useRef(slideWhen);

  // Measuring the layout React just committed, before the browser paints it, is what a layout
  // effect is for: no state is synced here.
  useLayoutEffect(() => {
    const node = container.current;
    if (node === null) return;
    const shouldSlide = slidWhen.current !== slideWhen && !reducedMotion();
    slidWhen.current = slideWhen;
    const origin = node.getBoundingClientRect().top;
    const seen = new Map<string, number>();

    for (const row of node.querySelectorAll<HTMLElement>("[data-shuffle-row]")) {
      const id = row.dataset["shuffleRow"] ?? "";
      // Relative to the list, so that scrolling the page in between is not a move. A row still
      // sliding is measured where it shows, so a new slide starts from there.
      const top = row.getBoundingClientRect().top - origin;
      const before = tops.current.get(id);
      if (shouldSlide && before !== undefined && before !== top) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], slide);
      }
      seen.set(id, top);
    }
    tops.current = seen;
  });

  return <div ref={container}>{children}</div>;
};

type RowProps = {
  id: string;
  children: ReactNode;
};

const Row = ({ id, children }: RowProps) => <div data-shuffle-row={id}>{children}</div>;

export const Shuffle = Object.assign(Root, { Row });
