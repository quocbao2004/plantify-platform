import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { PenLine } from "lucide-react";
import { ButtonCommon, CheckboxCommon, TextFieldCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";

const T = LABELS.rentals;
const CODE_LENGTH = 6;
const SECOND = 1000;

interface ContractSigningPanelProps {
  contractId: string;
  /** Phiên bản hợp đồng khách đang đọc. */
  version: string;
  onSigned: () => void;
  /** Hợp đồng vừa được sửa hoặc không còn chờ ký. */
  onOutdated: () => void;
}

/** Đồng ý, nhận mã qua email rồi ký hợp đồng. */
export function ContractSigningPanel({
  contractId,
  version,
  onSigned,
  onOutdated,
}: ContractSigningPanelProps) {
  const [agreed, setAgreed] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), SECOND);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Lỗi hiện ngay trong cửa sổ, vì thông báo chung nằm phía sau nó.
  const showError = (failure: unknown, fallback: string) => {
    const status = isAxiosError(failure) ? failure.response?.status : undefined;
    setError(status === 503 ? fallback : getApiErrorMessage(failure, fallback));
    if (status === 404 || status === 409) {
      // Nội dung đã đổi: khách đọc lại, đồng ý lại và nhận mã mới.
      setAgreed(false);
      setSentTo("");
      onOutdated();
    }
  };

  const sendCode = useMutation({
    mutationFn: () => rentalsApi.sendSigningCode(contractId, version),
    onMutate: () => setError(""),
    onSuccess: ({ email, resend_in }) => {
      setSentTo(email);
      setCode("");
      setResendIn(resend_in);
    },
    onError: (failure) => showError(failure, MESSAGES.RENTAL_CODE_SEND_ERROR),
    meta: { silentError: true },
  });

  const sign = useMutation({
    mutationFn: () => rentalsApi.sign(contractId, code),
    onMutate: () => setError(""),
    onSuccess: onSigned,
    onError: (failure) => showError(failure, MESSAGES.RENTAL_SIGN_ERROR),
    meta: { successMessage: MESSAGES.RENTAL_SIGNED, silentError: true },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (agreed && code.length === CODE_LENGTH && !sign.isPending) sign.mutate();
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-surface-200 pt-4">
      <CheckboxCommon
        label={T.SIGN_AGREE}
        labelClassName="text-sm text-surface-900"
        checked={agreed}
        onChange={(event) => setAgreed(event.target.checked)}
      />

      {sentTo ? (
        <>
          <p className="text-sm text-surface-600" role="status">
            {T.SIGN_CODE_SENT(sentTo)}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <TextFieldCommon
              label={T.SIGN_CODE}
              wrapperClassName="w-40"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            />
            <ButtonCommon
              type="submit"
              disabled={!agreed || code.length !== CODE_LENGTH}
              isLoading={sign.isPending}
            >
              <PenLine className="h-4 w-4" aria-hidden="true" />
              {T.SIGN_CONFIRM}
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              disabled={resendIn > 0 || sign.isPending}
              isLoading={sendCode.isPending}
              onClick={() => sendCode.mutate()}
            >
              {resendIn > 0 ? T.SIGN_RESEND_IN(resendIn) : T.SIGN_RESEND}
            </ButtonCommon>
          </div>
        </>
      ) : (
        <ButtonCommon
          type="button"
          disabled={!agreed}
          isLoading={sendCode.isPending}
          onClick={() => sendCode.mutate()}
        >
          {T.SIGN_SEND_CODE}
        </ButtonCommon>
      )}

      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
