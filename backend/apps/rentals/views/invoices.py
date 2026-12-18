from datetime import timedelta

from django.utils import timezone
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.chat.limits import client_address
from apps.payments.services.rental_payments import start_invoice_payment
from apps.rentals.models import RentalInvoice
from apps.rentals.serializers.invoices import AdminRentalInvoiceSerializer, RecordInvoicePaymentSerializer
from apps.rentals.services.invoices import record_manual_payment

Status = RentalInvoice.Status


def _invoices():
    return RentalInvoice.objects.select_related("contract__rental_order")


class RentalInvoicePayView(APIView):
    """VNPay link for an issued invoice of the customer's own contract."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        invoice = generics.get_object_or_404(_invoices(), pk=pk, contract__rental_order__user=request.user)
        address = client_address(request.META)
        url = start_invoice_payment(invoice, "127.0.0.1" if address == "unknown" else address)
        return Response({"payment_url": url})


class AdminInvoiceListView(APIView):
    """Tabs: OVERDUE (quá hạn), ISSUED (chờ thanh toán, gồm quá hạn), SCHEDULED, PAID, or every invoice."""
    permission_classes = [IsAdminOnly]

    def get(self, request):
        queryset = _invoices()
        tab = request.query_params.get("status", "").strip().upper()
        today = timezone.localdate()
        if tab == "OVERDUE":
            queryset = queryset.filter(status=Status.ISSUED, due_date__lt=today).order_by("due_date")
        elif tab in Status.values:
            queryset = queryset.filter(status=tab)
            if tab == Status.SCHEDULED:
                queryset = queryset.filter(issue_date__lte=today + timedelta(days=30))
            queryset = queryset.order_by("due_date")
        else:
            queryset = queryset.exclude(status=Status.SCHEDULED).order_by("-due_date")
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(contract__contract_code__icontains=search) | queryset.filter(
                invoice_code__icontains=search
            )
        return Response({"success": True, "data": AdminRentalInvoiceSerializer(queryset[:200], many=True).data})


class AdminInvoiceRecordPaymentView(APIView):
    """Admin ghi nhận khách đã chuyển khoản hoặc trả tiền mặt cho hóa đơn."""
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        input_ser = RecordInvoicePaymentSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        invoice = record_manual_payment(
            generics.get_object_or_404(_invoices(), pk=pk), user=request.user, **input_ser.validated_data
        )
        invoice.refresh_from_db()
        return Response({"success": True, "data": AdminRentalInvoiceSerializer(invoice).data})
