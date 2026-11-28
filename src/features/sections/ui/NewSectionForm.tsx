"use client";

import { useTranslations } from "next-intl";

import { SectionTitlePayload } from "@/contract/schemas/Section";
import { useCreateSection } from "@/features/sections/api/sections";
import { createForm } from "@/shared/form";
import { OpenLine } from "@/shared/ui/Line";

const SectionForm = createForm(SectionTitlePayload);

export const NewSectionForm = () => {
  const t = useTranslations();
  const create = useCreateSection();
  const form = SectionForm.useForm({ defaultValues: { title: "" } });

  // Sections are added one after the other: the line shows at once, the field empties and keeps
  // the focus. If the API refuses, the text comes back in the field, unless something else was
  // typed there meanwhile.
  const add = ({ title }: SectionTitlePayload) => {
    create.mutate(title, {
      onError: () => {
        if (form.getValues("title") === "") form.setValue("title", title);
      },
    });
    form.reset();
    form.setFocus("title");
  };

  return (
    <SectionForm form={form} onSubmit={add} emptySubmit="ignore">
      <OpenLine label={t("sections.addButton")}>
        <SectionForm.TextField
          name="title"
          label={t("sections.newTitle")}
          labelVisibility="hidden"
          placeholder={t("sections.newPlaceholder")}
          appearance="ghost"
          enterKeyHint="done"
        />
      </OpenLine>
    </SectionForm>
  );
};
