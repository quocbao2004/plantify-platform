import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, Printer, ShieldCheck } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { Product, ProductVariant } from "@/features/catalog";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND } from "@/utils";
import { notify } from "@/services/notifications";
import {
  rentalsApi,
  type UserRentalOrderResult,
} from "../api/rentalsApi";
import {
  DEFAULT_RENTAL_CARE_DAYS,
  DEFAULT_RENTAL_CARE_FREQ,
  DEFAULT_RENTAL_MONTHS,
  DEFAULT_RENTAL_PAYMENT_CYCLE,
  RENTAL_DEPOSIT_RATE,
  RENTAL_DURATION_MONTH_OPTIONS,
} from "../constants";

interface RentalRequestModalProps {
  open: boolean;
  onClose: () => void;
  product: Product;
  variant?: ProductVariant | null;
}

type ModalStep = "form" | "preview" | "created";

function addMonthsToDateString(startDateStr: string, months: number): string {
  const base = startDateStr ? new Date(startDateStr) : new Date();
  if (Number.isNaN(base.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const result = new Date(base);
  result.setMonth(result.getMonth() + months);
  return result.toISOString().slice(0, 10);
}

export const RentalRequestModal: React.FC<RentalRequestModalProps> = ({
  open,
  onClose,
  product,
  variant,
}) => {
  const user = useAuthStore((state) => state.user);

  const [step, setStep] = useState<ModalStep>("form");
  const [quantityInput, setQuantityInput] = useState("1");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [durationMonths, setDurationMonths] = useState(
    String(DEFAULT_RENTAL_MONTHS)
  );
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [email, setEmail] = useState("");
  const [idOrTax, setIdOrTax] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [previewHtml, setPreviewHtml] = useState("");
  const [createdOrder, setCreatedOrder] =
    useState<UserRentalOrderResult | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep("form");
    setCreatedOrder(null);
    setPreviewHtml("");
    setQuantityInput("1");
    setStartDate(new Date().toISOString().slice(0, 10));
    setDurationMonths(String(DEFAULT_RENTAL_MONTHS));
    const userExtra = user as { phone?: string; phone_number?: string } | null;
    setRecipientName(user?.full_name || "");
    setRecipientPhone(userExtra?.phone_number || userExtra?.phone || "");
    setEmail(user?.email || "");
    setDeliveryAddress("");
    setNotes("");
  }, [open, user]);

  const endDate = useMemo(
    () => addMonthsToDateString(startDate, Number(durationMonths) || 1),
    [startDate, durationMonths]
  );

  const quantity = Math.max(1, parseInt(quantityInput || "1", 10) || 1);
  const monthsCount = Math.max(1, Number(durationMonths) || 1);

  const unitRentalPrice =
    Number(variant?.deposit_vnd ?? product.min_rental_price_vnd ?? 0) || 0;
  const unitSaleValue =
    Number(variant?.sale_price_vnd ?? product.min_sale_price_vnd ?? 0) || 0;

  const estimatedTotalRental = unitRentalPrice * quantity * monthsCount;
  const estimatedDeposit = Math.round(
    unitSaleValue * quantity * RENTAL_DEPOSIT_RATE
  );

  const buildContractData = () => ({
    lessee_name: recipientName.trim(),
    lessee_address: deliveryAddress.trim(),
    lessee_id_or_tax: idOrTax.trim(),
    lessee_representative: recipientName.trim(),
    lessee_phone: recipientPhone.trim(),
    lessee_email: email.trim(),
    delivery_address: deliveryAddress.trim(),
    plant_name: product.name,
    plant_list: `${product.name} (${variant?.size_display || ""}) x ${quantity}`,
    rental_months: monthsCount,
    care_frequency_per_week: DEFAULT_RENTAL_CARE_FREQ,
    care_days: DEFAULT_RENTAL_CARE_DAYS,
    payment_cycle_months: DEFAULT_RENTAL_PAYMENT_CYCLE,
  });

  const handlePreviewContract = async () => {
    setIsPreviewing(true);
    try {
      const res = await rentalsApi.renderContractPreview({
        start_date: startDate,
        end_date: endDate,
        total_value: estimatedTotalRental,
        deposit_amount: estimatedDeposit,
        contract_data: buildContractData(),
      });
      setPreviewHtml(res.rendered_html);
      setStep("preview");
    } catch {
      notify.error(MESSAGES.RENTAL_CONTRACT_PREVIEW_ERROR);
    } finally {
      setIsPreviewing(false);
    }
  };

  const submitRentalOrder = async () => {
    if (!variant?.id) return;
    setIsSubmitting(true);
    try {
      const order = await rentalsApi.createRentalOrder({
        plant_detail_id: variant.id,
        quantity,
        start_date: startDate,
        end_date: endDate,
        delivery_address: deliveryAddress.trim(),
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        notes: notes.trim(),
        contract_data: buildContractData(),
      });
      setCreatedOrder(order);
      setStep("created");
      notify.success(MESSAGES.RENTAL_ORDER_CREATED);
    } catch {
      notify.error(MESSAGES.RENTAL_ORDER_CREATE_ERROR);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitRentalOrder();
  };

  const handlePrintContract = () => {
    const htmlContent =
      createdOrder?.contract?.terms_and_conditions || previewHtml;
    if (!htmlContent) return;

    const printWindow = window.open("", "_blank", "width=920,height=1000");
    if (!printWindow) return;

    printWindow.document.write(`
      <!doctype html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>${LABELS.rentals.BOOKING_HEADER_PAGE_TITLE}</title>
          <style>
            @page { size: A4; margin: 18mm 20mm; }
            body { font-family: "Times New Roman", serif; color: #111827; font-size: 13px; line-height: 1.6; }
            table { width: 100%; border-collapse: collapse; margin: 8px 0; }
            th, td { border: 1px solid #374151; padding: 6px 8px; text-align: left; }
          </style>
        </head>
        <body>${htmlContent}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  };

  const displayedContractHtml =
    createdOrder?.contract?.terms_and_conditions || previewHtml;

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={
        step === "created"
          ? LABELS.rentals.BOOKING_CONTRACT_READY_TITLE
          : step === "preview"
          ? LABELS.rentals.BOOKING_PREVIEW_TITLE
          : LABELS.rentals.BOOKING_MODAL_TITLE
      }
      className={step === "form" ? "max-w-2xl w-full" : "max-w-4xl w-full"}
    >
      {step === "form" ? (
        <FormCommon
          onSubmit={handleFormSubmit}
          isSubmitting={isSubmitting}
          className="space-y-4 pt-2"
        >
          <p className="text-xs text-surface-500">
            {LABELS.rentals.BOOKING_SUBTITLE}
          </p>

          {/* Selected Plant Banner */}
          <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider">
                {LABELS.rentals.BOOKING_PLANT_LABEL}
              </p>
              <p className="text-sm font-bold text-surface-900 truncate">
                {product.name}
                {variant?.size_display ? ` — ${variant.size_display}` : ""}
              </p>
            </div>
            <BadgeCommon variant="info" size="sm">
              {formatCurrencyVND(unitRentalPrice)}{" "}
              {LABELS.admin.PLANTS_RENTAL_PER_MONTH_SHORT}
            </BadgeCommon>
          </div>

          {/* Quantity & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_QUANTITY}
              type="number"
              min={1}
              value={quantityInput}
              onChange={(e) => setQuantityInput(e.target.value)}
              required
            />
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_START_DATE}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <SelectCommon
              label={LABELS.rentals.BOOKING_DURATION_MONTHS}
              options={RENTAL_DURATION_MONTH_OPTIONS}
              value={durationMonths}
              onChange={(e) => setDurationMonths(e.target.value)}
            />
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_END_DATE}
              type="date"
              value={endDate}
              disabled
            />
          </div>

          {/* Lessee Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_RECIPIENT_NAME}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              required
            />
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_RECIPIENT_PHONE}
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              required
            />
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_RECIPIENT_EMAIL}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextFieldCommon
              label={LABELS.rentals.BOOKING_ID_OR_TAX}
              value={idOrTax}
              onChange={(e) => setIdOrTax(e.target.value)}
            />
          </div>

          <TextFieldCommon
            label={LABELS.rentals.BOOKING_DELIVERY_ADDRESS}
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            required
          />

          <TextareaCommon
            label={LABELS.rentals.BOOKING_NOTES}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {/* Cost & 20% Deposit Summary */}
          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-1.5">
            <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              {LABELS.rentals.BOOKING_SUMMARY_TITLE}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
              <div>
                <p className="text-surface-500">
                  {LABELS.rentals.BOOKING_SUMMARY_MONTHLY}
                </p>
                <p className="font-semibold text-surface-900">
                  {formatCurrencyVND(unitRentalPrice * quantity)}
                </p>
              </div>
              <div>
                <p className="text-surface-500">
                  {LABELS.rentals.BOOKING_SUMMARY_TOTAL}
                </p>
                <p className="font-bold text-brand-dark">
                  {formatCurrencyVND(estimatedTotalRental)}
                </p>
              </div>
              <div>
                <p className="text-surface-500">
                  {LABELS.rentals.BOOKING_SUMMARY_DEPOSIT}
                </p>
                <p className="font-bold text-emerald-700">
                  {formatCurrencyVND(estimatedDeposit)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-surface-200">
            <ButtonCommon
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePreviewContract}
              isLoading={isPreviewing}
              disabled={isSubmitting}
            >
              <Eye className="w-4 h-4" />
              {LABELS.rentals.BOOKING_BTN_PREVIEW}
            </ButtonCommon>
            <ButtonCommon
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              {LABELS.rentals.BOOKING_BTN_SUBMIT}
            </ButtonCommon>
          </div>
        </FormCommon>
      ) : (
        <div className="space-y-4 pt-2">
          {step === "created" && createdOrder && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-emerald-900">
                    {LABELS.rentals.BOOKING_CONTRACT_READY_DESC}
                  </p>
                  <div className="flex flex-wrap gap-3 text-emerald-800">
                    <span>
                      {LABELS.rentals.BOOKING_ORDER_CODE_LABEL}{" "}
                      <strong>{createdOrder.order_code}</strong>
                    </span>
                    {createdOrder.contract?.contract_code && (
                      <span>
                        {LABELS.rentals.BOOKING_CONTRACT_CODE_LABEL}{" "}
                        <strong>{createdOrder.contract.contract_code}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Rendered Contract Document */}
          <div className="bg-surface-100 p-4 rounded-xl border border-surface-200 max-h-[60vh] overflow-y-auto">
            <div
              className="bg-white mx-auto max-w-[760px] p-8 rounded shadow-sm border border-surface-200 text-[13px] leading-relaxed font-serif"
              dangerouslySetInnerHTML={{ __html: displayedContractHtml }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-surface-200">
            {step === "preview" ? (
              <>
                <ButtonCommon
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStep("form")}
                >
                  {LABELS.rentals.BOOKING_BTN_BACK_EDIT}
                </ButtonCommon>
                <ButtonCommon
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void submitRentalOrder()}
                  isLoading={isSubmitting}
                >
                  {LABELS.rentals.BOOKING_BTN_SUBMIT}
                </ButtonCommon>
              </>
            ) : (
              <>
                <ButtonCommon
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrintContract}
                >
                  <Printer className="w-4 h-4" />
                  {LABELS.rentals.BOOKING_BTN_PRINT_PDF}
                </ButtonCommon>
                <ButtonCommon
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={onClose}
                >
                  {LABELS.rentals.BOOKING_BTN_CLOSE}
                </ButtonCommon>
              </>
            )}
          </div>
        </div>
      )}
    </ModalCommon>
  );
};
