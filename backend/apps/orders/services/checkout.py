from decimal import Decimal
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import PlantsDetail
from apps.orders.constants.shipping import resolve_hcmc_shipping_fee
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import vnpay_amount, vnpay_enabled
from config.exceptions import BusinessRuleError, ConflictError


ORDER_CODE_PREFIX = "PL"
ORDER_CODE_HEX_LENGTH = 8


def _generate_order_code() -> str:
    return f"{ORDER_CODE_PREFIX}-{uuid4().hex[:ORDER_CODE_HEX_LENGTH].upper()}"


def load_variants(items, *, lock=False):
    variants = PlantsDetail.objects.filter(pk__in=[item["plant_detail"] for item in items])
    variants = variants.select_related("plant__category").prefetch_related("media").order_by("pk")
    if lock:
        variants = variants.select_for_update(of=("self",))
    return {variant.pk: variant for variant in variants}


def _get_variant_primary_image(variant):
    if variant is None:
        return None
    media_items = list(variant.media.all())
    image_items = [m for m in media_items if m.media_type == "IMAGE"] or media_items
    primary = next((m for m in image_items if m.is_primary), None)
    chosen = primary or (image_items[0] if image_items else None)
    return chosen.file_url if chosen else None


def get_sale_price(variant):
    if (
        variant is None
        or not variant.plant.is_active
        or not variant.plant.category.is_active
        or variant.plant.service_type == PlantServiceType.RENT_ONLY
        or variant.status != PlantsDetail.PlantStatus.AVAILABLE
        or variant.sale_price <= 0
    ):
        return None
    return variant.sale_price


def shipping_fee(shipping_district: str = ""):
    return resolve_hcmc_shipping_fee(shipping_district)


def quote_cart(items, shipping_district: str = ""):
    variants = load_variants(items)
    lines = []
    subtotal = Decimal("0.00")
    for item in items:
        variant = variants.get(item["plant_detail"])
        price = get_sale_price(variant)
        quantity = item["quantity"]
        line_total = price * quantity if price is not None else Decimal("0.00")
        subtotal += line_total
        lines.append({
            "plant_detail": item["plant_detail"],
            "quantity": quantity,
            "name": variant.plant.name if price is not None else None,
            "slug": variant.plant.slug if price is not None else None,
            "size": variant.size if price is not None else "",
            "sku": variant.sku if price is not None else "",
            "category_name": variant.plant.category.name if price is not None and variant.plant.category else "",
            "primary_image": _get_variant_primary_image(variant) if price is not None else None,
            "unit_price": str(price) if price is not None else None,
            "line_total": str(line_total),
            "available_quantity": variant.stock_quantity if price is not None else 0,
        })
    fee = shipping_fee(shipping_district)
    return {
        "items": lines, "subtotal": str(subtotal), "shipping_fee": str(fee),
        "total": str(subtotal + fee), "vnpay_enabled": vnpay_enabled(),
    }


@transaction.atomic
def place_order(user, *, items, checkout_key, shipping_fee_confirmed, payment_method, shipping_district="", **delivery):
    # A user's retries serialize before we lock stock rows in primary-key order.
    type(user).objects.select_for_update().only("pk").get(pk=user.pk)
    existing_order = PurchaseOrder.objects.filter(user=user, checkout_key=checkout_key).first()
    if existing_order is not None:
        return existing_order, False
    online = payment_method == Transaction.PaymentMethod.VNPAY
    if online and not vnpay_enabled():
        raise BusinessRuleError("VNPay chưa được cấu hình.")

    fee = shipping_fee(shipping_district)
    if fee != shipping_fee_confirmed:
        raise ConflictError("Phí giao hàng đã thay đổi. Hãy kiểm tra lại đơn hàng.")

    variants = load_variants(items, lock=True)
    details = []
    total = fee
    for item in items:
        variant = variants.get(item["plant_detail"])
        price = get_sale_price(variant)
        quantity = item["quantity"]
        if price is None or quantity > variant.stock_quantity:
            raise ConflictError("Số lượng có thể mua đã thay đổi. Hãy kiểm tra lại giỏ hàng.")
        if price != item["unit_price"]:
            raise ConflictError("Giá cây đã thay đổi. Hãy kiểm tra và xác nhận lại đơn hàng.")

        line_total = price * quantity
        total += line_total
        variant.stock_quantity -= quantity
        details.append(PurchaseOrderDetail(
            plant_detail=variant, quantity=quantity, unit_price=price, total_price=line_total,
        ))

    if total >= Decimal("1000000000000"):
        raise BusinessRuleError("Tổng tiền vượt quá giới hạn cho một đơn hàng.")
    if online and (total != total.to_integral_value() or vnpay_amount(total) > 999999999999):
        raise BusinessRuleError("Tổng tiền không nằm trong giới hạn thanh toán VNPay.")

    order = PurchaseOrder.objects.create(
        user=user, checkout_key=checkout_key, order_code=_generate_order_code(),
        total_amount=total, shipping_fee=fee, **delivery,
    )
    for detail in details:
        detail.purchase_order = order
    PurchaseOrderDetail.objects.bulk_create(details)
    PlantsDetail.objects.bulk_update(list(variants.values()), ["stock_quantity"])
    Transaction.objects.create(
        user=user, purchase_order=order, transaction_code=uuid4().hex.upper() if online else order.order_code,
        amount=total, payment_method=payment_method,
    )
    return order, True


def restore_stock(order):
    items = list(order.details.values("plant_detail", "quantity"))
    variants = load_variants(items, lock=True)
    for item in items:
        variants[item["plant_detail"]].stock_quantity += item["quantity"]
    PlantsDetail.objects.bulk_update(list(variants.values()), ["stock_quantity"])


@transaction.atomic
def update_order_status(order_id, new_status):
    order = PurchaseOrder.objects.select_for_update().get(pk=order_id, checkout_key__isnull=False)
    status = PurchaseOrder.OrderStatus
    from apps.payments.services.vnpay import purchase_payment

    payment = purchase_payment(order)
    is_cod = payment.payment_method == Transaction.PaymentMethod.CASH
    if not is_cod and (payment.status != Transaction.TransactionStatus.SUCCESS or new_status == status.CANCELLED):
        return False

    allowed = {
        status.PENDING: (status.PROCESSING, status.CANCELLED),
        # PAID và PROCESSING cùng là bước "Đang chuẩn bị" (VNPay và COD), nên đều sang thẳng đang giao.
        status.PAID: (status.DELIVERING,),
        status.PROCESSING: (status.DELIVERING, status.CANCELLED),
        status.DELIVERING: (status.COMPLETED, status.CANCELLED),
    }
    if new_status not in allowed.get(order.status, ()):
        return False
    # Khách đang chờ duyệt hủy thì chưa được giao.
    if new_status == status.DELIVERING and order.has_pending_cancel_request():
        return False

    if new_status == status.CANCELLED:
        from apps.orders.services.shipment import cancel_shipments_for_purchase_order

        restore_stock(order)
        payment.status = Transaction.TransactionStatus.CANCELLED
        payment.save(update_fields=["status", "updated_at"])
        cancel_shipments_for_purchase_order(order)
        # Đơn đã hủy thì yêu cầu hủy còn chờ cũng coi như xong.
        order.pending_cancel_requests().update(status="COMPLETED", updated_at=timezone.now())
    elif new_status == status.DELIVERING:
        from apps.orders.services.shipment import ensure_shipment_for_purchase_order

        ensure_shipment_for_purchase_order(order)
    elif new_status == status.COMPLETED:
        from apps.orders.services.shipment import complete_shipments_for_purchase_order

        if is_cod:
            payment.status = Transaction.TransactionStatus.SUCCESS
            payment.save(update_fields=["status", "updated_at"])
        complete_shipments_for_purchase_order(order)

    order.status = new_status
    order.save(update_fields=["status", "updated_at"])
    return True
