"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui/Button";

type EditActionsProps = {
  onCancel: () => void;
};

// Save and Cancel, after a value edited in place. Save submits the surrounding form.
export const EditActions = ({ onCancel }: EditActionsProps) => {
  const t = useTranslations("actions");

  return (
    <>
      <Button type="submit">{t("save")}</Button>
      <Button variant="ghost" onClick={onCancel}>
        {t("cancel")}
      </Button>
    </>
  );
};
