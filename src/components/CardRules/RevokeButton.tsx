"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { revokeRuleAction, type RulesActionState } from "@/app/admin/cards/rules/actions";
import { Button } from "@/components/Button/Button";

/** „Odwołaj” przy jednej regule. Odwołana reguła zostaje w historii. */
export function RevokeButton({ ruleId }: { ruleId: string }) {
  const t = useTranslations("CardRules");
  const [state, action, pending] = useActionState<RulesActionState, FormData>(
    revokeRuleAction,
    null,
  );
  return (
    <form action={action}>
      <input type="hidden" name="ruleId" value={ruleId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {t("revoke")}
      </Button>
      {state?.status === "failed" && <span role="alert"> {t(`errors.${state.code}`)}</span>}
    </form>
  );
}
