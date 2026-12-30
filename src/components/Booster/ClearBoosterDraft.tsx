"use client";

import { useEffect } from "react";
import { boosterDraftKey, deleteDraft } from "@/lib/draft-store";

/** Po potwierdzonym zapisie na serwerze (strona boostera z ?sent=1) szkic w telefonie znika. */
export function ClearBoosterDraft({ profileId }: { profileId: string }) {
  useEffect(() => {
    void deleteDraft(boosterDraftKey(profileId));
  }, [profileId]);
  return null;
}
