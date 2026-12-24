import re
from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from apps.orders.constants.shipping import INVALID_HCMC_DISTRICT_ERROR, is_valid_hcmc_district
from apps.rentals.constants.orders import (
    CITIZEN_ID_ERROR,
    DUPLICATE_PLANT_ERROR,
    END_DATE_TOO_EARLY_ERROR,
    END_DATE_TOO_LATE_ERROR,
    MAX_LEAD_DAYS,
    MAX_LINE_QUANTITY,
    MAX_RENTAL_LINES,
    MAX_RENTAL_MONTHS,
    MIN_LEAD_DAYS,
    MIN_RENTAL_DAYS,
    REPRESENTATIVE_REQUIRED_ERROR,
    START_DATE_TOO_EARLY_ERROR,
    START_DATE_TOO_LATE_ERROR,
    SURVEY_MIN_PLANTS,
    TAX_CODE_ERROR,
    CustomerType,
    PaymentPlan,
)
from apps.rentals.models import RentalContract, RentalExtension, RentalOrder, RentalOrderDetail
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import vnpay_enabled
from apps.rentals.services.availability import available_quantity, load_variants
from apps.rentals.constants.assignment import DeliverySlot
from apps.rentals.constants.delivery_failure import FailureReason
from apps.rentals.constants.handover import HANDOVER_PHOTO_REQUIRED_ERROR
from apps.rentals.services.asset_assignment import delivery_shipment, slot_of
from apps.rentals.serializers.shipment_history import shipment_history
from apps.rentals.services.delivery_failure import order_refund
from apps.rentals.services.first_payment import first_payment_for, open_payment_filter
from apps.rentals.utils.citizen_id import is_valid_citizen_id
from apps.rentals.utils.rental_periods import rental_end_date

_TAX_CODE = re.compile(r"\d{10}(-?\d{3})?")
_PHONE = r"^(?:0[35789][0-9]{8}|\+?84[35789][0-9]{8})$"


class RentalLineInputSerializer(serializers.Serializer):
    plant_detail = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_LINE_QUANTITY)


class RentalQuoteInputSerializer(serializers.Serializer):
    items = RentalLineInputSerializer(many=True, allow_empty=False, max_length=MAX_RENTAL_LINES)
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    payment_plan = serializers.ChoiceField(choices=PaymentPlan.choices)
    delivery_district = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")

    def validate_items(self, items):
        if len({item["plant_detail"] for item in items}) != len(items):
            raise serializers.ValidationError(DUPLICATE_PLANT_ERROR)
        return items

    def validate_start_date(self, value):
        today = timezone.localdate()
        earliest = today + timedelta(days=MIN_LEAD_DAYS)
        latest = today + timedelta(days=MAX_LEAD_DAYS)
        if value < earliest:
            raise serializers.ValidationError(
                START_DATE_TOO_EARLY_ERROR.format(date=f"{earliest:%d/%m/%Y}")
            )
        if value > latest:
            raise serializers.ValidationError(
                START_DATE_TOO_LATE_ERROR.format(date=f"{latest:%d/%m/%Y}")
            )
        return value

    def validate(self, attrs):
        start, end = attrs["start_date"], attrs["end_date"]
        earliest = start + timedelta(days=MIN_RENTAL_DAYS - 1)
        latest = rental_end_date(start, MAX_RENTAL_MONTHS)
        if end < earliest:
            raise serializers.ValidationError({
                "end_date": END_DATE_TOO_EARLY_ERROR.format(
                    days=MIN_RENTAL_DAYS, date=f"{earliest:%d/%m/%Y}"
                )
            })
        if end > latest:
            raise serializers.ValidationError({
                "end_date": END_DATE_TOO_LATE_ERROR.format(
                    months=MAX_RENTAL_MONTHS, date=f"{latest:%d/%m/%Y}"
                )
            })
        return attrs


class RentalQuoteSerializer(serializers.Serializer):
    """Amounts as strings, like every other money field of the API."""

    def to_representation(self, quote):
        return {
            "items": [
                {
                    "plant_detail": str(line.variant.pk),
                    "name": line.variant.plant.name,
                    "size": line.variant.size,
                    "quantity": line.quantity,
                    "available_quantity": line.available,
                    "rental_price": str(line.variant.rental_price),
                    "monthly_amount": str(line.monthly),
                }
                for line in quote.lines
            ],
            "term": quote.term,
            "discount_percent": float(quote.discount_rate * 100),
            "discount_amount": str(quote.discount),
            "monthly_amount": str(quote.monthly),
            "total_rental_amount": str(quote.total),
            "deposit_amount": str(quote.deposit),
            "delivery_fee": str(quote.delivery_fee),
            "first_period_amount": str(quote.first_period),
            "first_payment_amount": str(quote.first_payment),
        }


class RentalRequestPreviewSerializer(RentalQuoteInputSerializer):
    customer_type = serializers.ChoiceField(choices=CustomerType.choices)
    lessee_name = serializers.CharField(max_length=255)
    id_number = serializers.CharField(max_length=50)
    representative = serializers.CharField(max_length=255, allow_blank=True, default="")
    position = serializers.CharField(max_length=100, allow_blank=True, default="")
    email = serializers.EmailField()
    recipient_name = serializers.CharField(max_length=255)
    recipient_phone = serializers.RegexField(
        _PHONE,
        max_length=20,
        error_messages={"invalid": "Số điện thoại Việt Nam không hợp lệ."},
    )
    delivery_address = serializers.CharField(max_length=500)
    delivery_district = serializers.CharField(max_length=100)
    notes = serializers.CharField(max_length=1000, allow_blank=True, default="")

    def validate_delivery_district(self, value):
        if not is_valid_hcmc_district(value):
            raise serializers.ValidationError(INVALID_HCMC_DISTRICT_ERROR)
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        is_company = attrs["customer_type"] == CustomerType.COMPANY
        id_number = attrs["id_number"].replace(" ", "")
        if is_company and not _TAX_CODE.fullmatch(id_number):
            raise serializers.ValidationError({"id_number": TAX_CODE_ERROR})
        if not is_company and not is_valid_citizen_id(id_number):
            raise serializers.ValidationError({"id_number": CITIZEN_ID_ERROR})
        if is_company and not attrs["representative"]:
            raise serializers.ValidationError({"representative": REPRESENTATIVE_REQUIRED_ERROR})

        attrs["lessee_info"] = {
            "name": attrs["lessee_name"],
            "address": attrs["delivery_address"],
            "id_number": id_number,
            "representative": attrs["representative"] if is_company else "",
            "position": attrs["position"] if is_company else "",
            "phone": attrs["recipient_phone"],
            "email": attrs["email"],
        }
        return attrs


class RentalRequestSerializer(RentalRequestPreviewSerializer):
    # Số tiền khách đã thấy ở bản xem trước, chỉ để phát hiện giá vừa đổi.
    total_rental_amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    deposit_amount = serializers.DecimalField(max_digits=14, decimal_places=2)


class CancelRentalOrderSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, allow_blank=True, default="")


class CustomerRentalLineSerializer(serializers.ModelSerializer):
    plant_name = serializers.CharField(source="plant_detail.plant.name", read_only=True)
    plant_size = serializers.CharField(source="plant_detail.size", read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = RentalOrderDetail
        fields = ["id", "plant_name", "plant_size", "image", "quantity", "rental_price", "total_price"]

    def get_image(self, obj):
        media = list(obj.plant_detail.media.all())
        chosen = next((item for item in media if item.is_primary), media[0] if media else None)
        return chosen.file_url if chosen else None


class CustomerRentalContractSerializer(serializers.ModelSerializer):
    invoices = serializers.SerializerMethodField()

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "contract_code",
            "status",
            "sign_deadline",
            "signed_date",
            "care_suspended_at",
            "terminated_for_debt_at",
            "invoices",
        ]

    def get_invoices(self, contract) -> list[dict]:
        """Hóa đơn tháng (BR-12), kể cả kỳ chưa phát hành để khách biết lịch trả."""
        from apps.rentals.serializers.invoices import RentalInvoiceSerializer

        return RentalInvoiceSerializer(contract.invoices.all(), many=True).data


class CustomerRentalOrderSerializer(serializers.ModelSerializer):
    details = CustomerRentalLineSerializer(many=True, read_only=True)
    contract = CustomerRentalContractSerializer(read_only=True)
    payment_plan_display = serializers.CharField(source="get_payment_plan_display", read_only=True)
    first_payment = serializers.SerializerMethodField()
    delivery = serializers.SerializerMethodField()
    delivery_history = serializers.SerializerMethodField()
    handover = serializers.SerializerMethodField()
    refund = serializers.SerializerMethodField()
    terms = serializers.SerializerMethodField()

    class Meta:
        model = RentalOrder
        fields = [
            "id",
            "order_code",
            "status",
            "start_date",
            "end_date",
            "total_rental_amount",
            "deposit_amount",
            "payment_plan",
            "payment_plan_display",
            "delivery_address",
            "recipient_name",
            "recipient_phone",
            "notes",
            "cancel_reason",
            "failed_deliveries",
            "last_failure_reason",
            "refund",
            "details",
            "contract",
            "payment_deadline",
            "first_payment",
            "delivery",
            "delivery_history",
            "handover",
            "terms",
            "created_at",
        ]
        read_only_fields = fields

    def get_terms(self, order) -> list[dict]:
        """Từng kỳ thuê khi hợp đồng đã gia hạn: kỳ đầu rồi mỗi lần gia hạn đã thanh toán; chưa gia hạn thì rỗng."""
        contract = getattr(order, "contract", None)
        if contract is None:
            return []
        extensions = [e for e in contract.extensions.all() if e.status == RentalExtension.Status.PAID]
        if not extensions:
            return []
        extensions.sort(key=lambda e: e.previous_end_date)
        terms = [
            {
                "months": None,
                "start_date": order.start_date,
                "end_date": extensions[0].previous_end_date,
                "amount": order.total_rental_amount,
            }
        ]
        terms += [
            {
                "months": e.months,
                "start_date": e.start_date or e.previous_end_date + timedelta(days=1),
                "end_date": e.new_end_date,
                "amount": e.amount,
            }
            for e in extensions
        ]
        return terms

    def get_handover(self, order) -> dict | None:
        """The latest handover record, shown while waiting and kept for the record afterwards."""
        handover = next(iter(order.handovers.all()), None)
        if handover is None:
            return None
        return {
            "id": str(handover.id),
            "status": handover.status,
            "created_at": handover.created_at,
            "items": handover.items,
            "notes": handover.notes,
            "staff_name": handover.created_by.full_name if handover.created_by else "",
            "responded_at": handover.responded_at,
            "reject_reason": handover.reject_reason,
        }

    def get_delivery_history(self, order):
        contract = getattr(order, "contract", None)
        return shipment_history(contract.ship_tasks.all()) if contract else []

    def get_delivery(self, order) -> dict | None:
        """The booked delivery of the plants, once the warehouse has picked them."""
        if order.status not in (RentalOrder.RentalStatus.PREPARED, RentalOrder.RentalStatus.HANDOVER):
            return None
        shipment = delivery_shipment(order)
        if shipment is None:
            return None
        slot = slot_of(shipment.scheduled_date)
        return {
            "ship_code": shipment.ship_code,
            "status": shipment.status,
            "status_display": shipment.get_status_display(),
            "scheduled_date": shipment.scheduled_date,
            "slot": slot,
            "slot_display": DeliverySlot(slot).label if slot else "",
            "staff_name": shipment.staff.user.full_name if shipment.staff else "",
            "staff_phone": shipment.staff.user.phone if shipment.staff else "",
            "fee": shipment.cod_amount,
        }

    def get_refund(self, order) -> dict | None:
        """Money owed back when the plants could not be delivered."""
        if order.status != RentalOrder.RentalStatus.CANCELLED:
            return None
        refund = order_refund(order)
        if refund is None:
            return None
        return {
            "refund_code": refund.refund_code,
            "amount": refund.amount,
            "reason": refund.reason,
            "status": refund.status,
            "status_display": refund.get_status_display(),
            "created_at": refund.created_at,
            "processed_at": refund.processed_at,
            "notes": refund.notes,
        }

    def get_first_payment(self, order) -> dict | None:
        """Amounts and the state of the VNPay payment, once the contract is signed."""
        statuses = (
            RentalOrder.RentalStatus.CONTRACT_SIGNED,
            RentalOrder.RentalStatus.PAID,
            RentalOrder.RentalStatus.PREPARED,
            RentalOrder.RentalStatus.HANDOVER,
            RentalOrder.RentalStatus.ACTIVE,
        )
        contract = getattr(order, "contract", None)
        if order.status not in statuses or contract is None:
            return None
        amounts = first_payment_for(order)
        payments = [
            payment
            for payment in contract.transactions.all()
            if payment.transaction_type == Transaction.TransactionType.RENTAL_DEPOSIT
        ]
        latest = max(payments, key=lambda payment: payment.transaction_date, default=None)
        window = open_payment_filter()
        in_progress = bool(
            latest
            and latest.status == window["status"]
            and latest.payment_method == window["payment_method"]
            and latest.transaction_date > window["transaction_date__gt"]
        )
        due = order.status == RentalOrder.RentalStatus.CONTRACT_SIGNED and (
            order.payment_deadline is None or order.payment_deadline > timezone.now()
        )
        return {
            "deposit": str(amounts.deposit),
            "rent": str(amounts.rent),
            "delivery_fee": str(amounts.delivery_fee),
            "total": str(amounts.total),
            "status": latest.status if latest else None,
            "in_progress": in_progress,
            "paid_at": next(
                (p.updated_at for p in payments if p.status == Transaction.TransactionStatus.SUCCESS), None
            ),
            "can_pay": due and vnpay_enabled(),
            # Trả tiền mặt khi nhận cây (COD): chọn được khi còn hạn trả lần đầu.
            "can_choose_cod": due,
            "method": latest.payment_method if latest else None,
            "cod": bool(latest and latest.payment_method == Transaction.PaymentMethod.CASH),
        }


class AdminRentalOrderSerializer(CustomerRentalOrderSerializer):
    user_email = serializers.CharField(source="user.email", read_only=True)
    needs_survey = serializers.SerializerMethodField()

    class Meta(CustomerRentalOrderSerializer.Meta):
        fields = [
            *CustomerRentalOrderSerializer.Meta.fields,
            "user_email",
            "lessee_info",
            "survey_notes",
            "needs_survey",
        ]
        read_only_fields = fields

    def get_needs_survey(self, order) -> bool:
        # Chỉ công ty mới có người đại diện.
        is_company = bool(order.lessee_info.get("representative"))
        return is_company or sum(line.quantity for line in order.details.all()) >= SURVEY_MIN_PLANTS


class AdminRentalOrderDetailSerializer(AdminRentalOrderSerializer):
    available_quantities = serializers.SerializerMethodField()
    assigned_assets = serializers.SerializerMethodField()

    class Meta(AdminRentalOrderSerializer.Meta):
        fields = [*AdminRentalOrderSerializer.Meta.fields, "available_quantities", "assigned_assets"]
        read_only_fields = fields

    def get_available_quantities(self, order) -> dict[str, int]:
        """Plants left for each line; only matters while the order waits for review."""
        if order.status != RentalOrder.RentalStatus.PENDING:
            return {}
        lines = order.details.all()
        variants = load_variants(line.plant_detail_id for line in lines)
        return {str(line.pk): available_quantity(variants[line.plant_detail_id]) for line in lines}

    def get_assigned_assets(self, order) -> list[dict]:
        return [
            {"id": str(link.asset_id), "asset_code": link.asset.asset_code, "detail": str(link.detail_id)}
            for link in order.assets.select_related("asset")
        ]


class AssetChoiceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    asset_code = serializers.CharField()
    health_condition = serializers.CharField()
    health_display = serializers.CharField(source="get_health_condition_display")
    current_location = serializers.CharField()
    notes = serializers.CharField()


class AssignAssetsInputSerializer(serializers.Serializer):
    assets = serializers.ListField(child=serializers.UUIDField(), allow_empty=False, max_length=500)
    delivery_date = serializers.DateField()
    slot = serializers.ChoiceField(choices=DeliverySlot.choices)


class HandoverInputSerializer(serializers.Serializer):
    # Một ảnh chụp toàn bộ cây tại vị trí đặt; `photos` (mã cây -> ảnh) vẫn nhận cho bản cũ.
    photo = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    photos = serializers.DictField(child=serializers.CharField(max_length=1000), required=False, default=dict)
    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs["photo"].strip() and not attrs["photos"]:
            raise serializers.ValidationError({"photo": HANDOVER_PHOTO_REQUIRED_ERROR})
        return attrs


class FailedDeliveryInputSerializer(serializers.Serializer):
    reason = serializers.ChoiceField(choices=FailureReason.choices)
    # Ngày khách hẹn; bỏ trống thì hệ thống tự chọn ngày làm việc kế tiếp.
    next_date = serializers.DateField(required=False, allow_null=True, default=None)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class CompleteRefundSerializer(serializers.Serializer):
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class HandoverRejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, allow_blank=True)


class SurveyNotesSerializer(serializers.ModelSerializer):
    survey_notes = serializers.CharField(max_length=2000, allow_blank=True)

    class Meta:
        model = RentalOrder
        fields = ["survey_notes"]
