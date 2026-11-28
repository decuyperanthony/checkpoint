import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Schema } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Item } from "@/contract/schemas/Item";
import { Section } from "@/contract/schemas/Section";
import { makeFakeApi } from "@/server/testing/fakeApi";
import { renderScreen } from "@/shared/testing/renderScreen";

import { useCheckItem, useCreateItem, useItems, useMoveItem, useRemoveItem, useUpdateItem } from "./items";

const fakeApi = makeFakeApi();
const fetchSpy = vi.fn<typeof fetch>(fakeApi.fetch);
vi.stubGlobal("fetch", fetchSpy);

beforeEach(() => {
  fakeApi.reset();
  fetchSpy.mockImplementation(fakeApi.fetch);
});

const post = async (path: string, body: unknown) =>
  (
    await fakeApi.fetch(`http://localhost/api${path}`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  ).json();

// "Lait" on the line Courses, "Rapport" on the line Travail.
const seed = async () => {
  const courses = Schema.decodeUnknownSync(Section)(
    await post("/sections", { id: crypto.randomUUID(), title: "Courses" }),
  );
  const work = Schema.decodeUnknownSync(Section)(
    await post("/sections", { id: crypto.randomUUID(), title: "Travail" }),
  );
  Schema.decodeUnknownSync(Item)(
    await post(`/sections/${courses.id}/items`, { id: crypto.randomUUID(), content: "Lait" }),
  );
  Schema.decodeUnknownSync(Item)(
    await post(`/sections/${work.id}/items`, { id: crypto.randomUUID(), content: "Rapport" }),
  );
  return { courses, work };
};

const Stations = ({ moveTo }: { moveTo: Section }) => {
  const { data: items } = useItems();
  const move = useMoveItem();
  const milk = items.find((item) => item.content === "Lait");

  return (
    <>
      <ul aria-label="Travail">
        {items
          .filter((item) => item.sectionId === moveTo.id)
          .map((item) => (
            <li key={item.id}>{item.content}</li>
          ))}
      </ul>
      <button type="button" onClick={() => milk && move.mutate({ id: milk.id, sectionId: moveTo.id, position: 0 })}>
        Envoyer le lait au travail
      </button>
    </>
  );
};

const stationsOfWork = () =>
  within(screen.getByRole("list", { name: "Travail" }))
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

describe("useMoveItem", () => {
  it("shows an item on another line at once, before the API answers", async () => {
    const { work } = await seed();
    renderScreen(<Stations moveTo={work} />);
    await screen.findByText("Rapport");
    fetchSpy.mockImplementation((input, init) =>
      init?.method === "PATCH" ? new Promise<Response>(() => undefined) : fakeApi.fetch(input, init),
    );

    await userEvent.click(screen.getByRole("button", { name: "Envoyer le lait au travail" }));

    expect(stationsOfWork()).toEqual(["Lait", "Rapport"]);
  });

  it("puts the item back on its line when the move fails", async () => {
    const { work } = await seed();
    renderScreen(<Stations moveTo={work} />);
    await screen.findByText("Rapport");
    fetchSpy.mockImplementation((input, init) =>
      init?.method === "PATCH"
        ? Promise.resolve(new Response(JSON.stringify({ _tag: "ItemNotFound" }), { status: 404 }))
        : fakeApi.fetch(input, init),
    );

    await userEvent.click(screen.getByRole("button", { name: "Envoyer le lait au travail" }));

    await vi.waitFor(() => expect(stationsOfWork()).toEqual(["Rapport"]));
  });

  it("keeps the item on its new line once the API has answered", async () => {
    const { work } = await seed();
    renderScreen(<Stations moveTo={work} />);
    await screen.findByText("Rapport");

    await userEvent.click(screen.getByRole("button", { name: "Envoyer le lait au travail" }));

    await vi.waitFor(() => expect(stationsOfWork()).toEqual(["Lait", "Rapport"]));
  });
});

// The stations of Courses, with buttons that add, rename and remove one.
const Courses = ({ courses }: { courses: Section }) => {
  const { data: items } = useItems();
  const create = useCreateItem();
  const update = useUpdateItem();
  const remove = useRemoveItem();
  const check = useCheckItem();
  const milk = items.find((item) => item.content === "Lait");
  const bread = items.find((item) => item.content === "Pain");

  return (
    <>
      <ul aria-label="Courses">
        {items
          .filter((item) => item.sectionId === courses.id)
          .map((item) => (
            <li key={item.id} aria-current={item.done}>
              {item.content}
            </li>
          ))}
      </ul>
      <button type="button" onClick={() => bread && check.mutate({ id: bread.id, done: true })}>
        Cocher le pain
      </button>
      <button type="button" onClick={() => create.mutate({ sectionId: courses.id, content: "Pain" })}>
        Ajouter du pain
      </button>
      <button
        type="button"
        onClick={() => milk && update.mutate({ id: milk.id, changes: { content: "Lait d'avoine" } })}
      >
        Changer le lait
      </button>
      <button type="button" onClick={() => milk && remove.mutate(milk.id)}>
        Retirer le lait
      </button>
    </>
  );
};

const stationsOfCourses = () =>
  within(screen.getByRole("list", { name: "Courses" }))
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

const answerNever = (method: string) =>
  fetchSpy.mockImplementation((input, init) =>
    init?.method === method ? new Promise<Response>(() => undefined) : fakeApi.fetch(input, init),
  );

const answerNotFound = (method: string) =>
  fetchSpy.mockImplementation((input, init) =>
    init?.method === method
      ? Promise.resolve(new Response(JSON.stringify({ _tag: "SectionNotFound" }), { status: 404 }))
      : fakeApi.fetch(input, init),
  );

describe.each([
  { action: "Ajouter du pain", method: "POST", shown: ["Lait", "Pain"] },
  { action: "Changer le lait", method: "PATCH", shown: ["Lait d'avoine"] },
  { action: "Retirer le lait", method: "DELETE", shown: [] },
])("$action", ({ action, method, shown }) => {
  it("shows the change at once, before the API answers", async () => {
    const { courses } = await seed();
    renderScreen(<Courses courses={courses} />);
    await screen.findByText("Lait");
    answerNever(method);

    await userEvent.click(screen.getByRole("button", { name: action }));

    expect(stationsOfCourses()).toEqual(shown);
  });

  it("puts the line back when the API refuses", async () => {
    const { courses } = await seed();
    renderScreen(<Courses courses={courses} />);
    await screen.findByText("Lait");
    answerNotFound(method);

    await userEvent.click(screen.getByRole("button", { name: action }));

    await vi.waitFor(() => expect(stationsOfCourses()).toEqual(["Lait"]));
  });

  it("keeps the change once the API has answered", async () => {
    const { courses } = await seed();
    renderScreen(<Courses courses={courses} />);
    await screen.findByText("Lait");

    await userEvent.click(screen.getByRole("button", { name: action }));

    await vi.waitFor(() => expect(stationsOfCourses()).toEqual(shown));
  });
});

describe("a station just added", () => {
  it("can be checked at once: the check reaches the API once the station exists there", async () => {
    const { courses } = await seed();
    renderScreen(<Courses courses={courses} />);
    await screen.findByText("Lait");
    const answers: Array<() => void> = [];
    fetchSpy.mockImplementation((input, init) =>
      init?.method === "POST"
        ? new Promise<Response>((resolve) => {
            answers.push(() => resolve(fakeApi.fetch(input, init)));
          })
        : fakeApi.fetch(input, init),
    );

    await userEvent.click(screen.getByRole("button", { name: "Ajouter du pain" }));
    await userEvent.click(screen.getByRole("button", { name: "Cocher le pain" }));

    expect(screen.getByText("Pain")).toHaveAttribute("aria-current", "true");
    for (const answer of answers) answer();
    await vi.waitFor(async () => {
      const saved = await (await fakeApi.fetch("http://localhost/api/items")).json();
      expect(saved).toContainEqual(expect.objectContaining({ content: "Pain", done: true }));
    });
    expect(screen.getByText("Pain")).toHaveAttribute("aria-current", "true");
  });
});

describe("a refused change", () => {
  it("goes away alone: changes still on their way stay shown", async () => {
    const { courses } = await seed();
    renderScreen(<Courses courses={courses} />);
    await screen.findByText("Lait");
    fetchSpy.mockImplementation((input, init) => {
      if (init?.method === "PATCH") {
        return Promise.resolve(new Response(JSON.stringify({ _tag: "ItemNotFound" }), { status: 404 }));
      }
      return init?.method === "POST" ? new Promise<Response>(() => undefined) : fakeApi.fetch(input, init);
    });

    await userEvent.click(screen.getByRole("button", { name: "Changer le lait" }));
    await userEvent.click(screen.getByRole("button", { name: "Ajouter du pain" }));

    await vi.waitFor(() => expect(stationsOfCourses()).toEqual(["Lait", "Pain"]));
  });
});
