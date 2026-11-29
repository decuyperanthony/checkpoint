import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Shuffle } from "./Shuffle";

// jsdom has no layout: each row sits 44px below the one before it, in DOM order.
const rowHeight = 44;
const topOf = (element: Element) => {
  const rows = [...document.querySelectorAll("[data-shuffle-row]")];
  return Math.max(rows.indexOf(element), 0) * rowHeight;
};

const animate = vi.fn<Element["animate"]>();

beforeEach(() => {
  // A method mock needs `this`, the element measured, which an arrow function cannot receive.
  // oxlint-disable-next-line checkpoint/arrow-functions
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function measure(this: Element) {
    return DOMRect.fromRect({ y: topOf(this), height: rowHeight });
  });
  vi.spyOn(Element.prototype, "animate").mockImplementation(animate);
});

afterEach(() => {
  vi.restoreAllMocks();
  animate.mockClear();
});

const List = ({ order, slideWhen }: { order: ReadonlyArray<string>; slideWhen: string }) => (
  <Shuffle slideWhen={slideWhen}>
    {order.map((id) => (
      <Shuffle.Row key={id} id={id}>
        {id}
      </Shuffle.Row>
    ))}
  </Shuffle>
);

describe("Shuffle", () => {
  it("slides the rows that moved from where they were when asked to", () => {
    const { rerender } = render(<List order={["Lait", "Pain", "Oeufs"]} slideWhen="" />);

    rerender(<List order={["Pain", "Oeufs", "Lait"]} slideWhen="Lait" />);

    const slides = animate.mock.calls.map(([keyframes]) => keyframes);
    expect(slides).toEqual([
      [{ transform: "translateY(44px)" }, { transform: "none" }],
      [{ transform: "translateY(44px)" }, { transform: "none" }],
      [{ transform: "translateY(-88px)" }, { transform: "none" }],
    ]);
  });

  it("moves rows at once when the reorder is not one to slide", () => {
    const { rerender } = render(<List order={["Lait", "Pain"]} slideWhen="" />);

    rerender(<List order={["Pain", "Lait"]} slideWhen="" />);

    expect(animate).not.toHaveBeenCalled();
  });

  it("does not slide when motion is reduced", () => {
    const answer = window.matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      ...answer(query),
      matches: query === "(prefers-reduced-motion: reduce)",
    }));
    const { rerender } = render(<List order={["Lait", "Pain"]} slideWhen="" />);

    rerender(<List order={["Pain", "Lait"]} slideWhen="Lait" />);

    expect(animate).not.toHaveBeenCalled();
  });
});
