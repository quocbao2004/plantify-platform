import { useState, type FormEvent } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { LESSOR_FIELDS } from "../../constants/contracts";
import { useLessorProfile, useSaveLessorProfile } from "../../hooks/useAdminContracts";
import type { LessorProfile } from "../../types";

const T = LABELS.contractTemplates;

function LessorProfileForm({ profile, onSaved }: { profile: LessorProfile; onSaved: () => void }) {
  const [values, setValues] = useState(profile);
  const saveProfile = useSaveLessorProfile();

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveProfile.mutate(values, { onSuccess: onSaved });
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm text-surface-600">{T.STORE_INFO_TEXT}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {LESSOR_FIELDS.map(({ name, label, maxLength }) => (
          <TextFieldCommon
            key={name}
            type={name === "email" ? "email" : "text"}
            label={label}
            maxLength={maxLength}
            value={values[name]}
            onChange={(event) => setValues({ ...values, [name]: event.target.value })}
          />
        ))}
      </div>
      <div className="flex justify-end">
        <ButtonCommon type="submit" isLoading={saveProfile.isPending}>
          {T.STORE_SAVE}
        </ButtonCommon>
      </div>
    </form>
  );
}

export function LessorProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: profile } = useLessorProfile(open);

  return (
    <ModalCommon open={open} onClose={onClose} title={T.STORE_INFO}>
      {profile ? (
        <LessorProfileForm profile={profile} onSaved={onClose} />
      ) : (
        <p className="text-sm text-surface-500">{LABELS.common.LOADING_DATA}</p>
      )}
    </ModalCommon>
  );
}
