import { useState, type FormEvent } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { LESSOR_FIELDS } from "../../constants/contracts";
import { useLessorProfile, useSaveLessorProfile } from "../../hooks/useAdminContracts";
import type { LessorProfile, LessorProfileState } from "../../types";

const T = LABELS.contractTemplates;

function LessorProfileForm({ profile, onSaved }: { profile: LessorProfileState; onSaved: () => void }) {
  const [values, setValues] = useState<LessorProfile>(profile);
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
            helperText={
              values[name] !== profile[name]
                ? undefined
                : profile.sample_fields.includes(name)
                  ? T.STORE_FIELD_SAMPLE
                  : profile.missing_fields.includes(name)
                    ? T.STORE_FIELD_MISSING
                    : undefined
            }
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

/** Dải nhắc trên trang Mẫu hợp đồng khi thông tin Bên A còn trống hoặc còn là dữ liệu mẫu. */
export function LessorProfileNotice({ onFix }: { onFix: () => void }) {
  const { data: profile } = useLessorProfile(true);
  if (!profile) return null;
  const sample = profile.sample_fields.length;
  const missing = profile.missing_fields.length;
  if (!sample && !missing) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
    >
      <div className="space-y-1">
        {missing ? <p>{T.STORE_MISSING_WARNING(missing)}</p> : null}
        {sample ? <p>{T.STORE_SAMPLE_WARNING(sample)}</p> : null}
      </div>
      <ButtonCommon size="sm" variant="outline" onClick={onFix}>
        {T.STORE_FIX}
      </ButtonCommon>
    </div>
  );
}
