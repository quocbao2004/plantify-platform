from django.db.models import Q
from rest_framework import generics, permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.rentals.constants.contracts import RENTAL_DEPOSIT_PERCENT
from apps.rentals.models import ContractTemplate, RentalOrder
from apps.rentals.serializers import ContractTemplateSerializer
from apps.rentals.services.contracts import (
    build_contract_context,
    calculate_rental_deposit_amount,
    ensure_default_contract_template,
    render_contract_html,
)


class ContractTemplateListCreateView(generics.ListCreateAPIView):
    serializer_class = ContractTemplateSerializer
    permission_classes = [IsAdminOnly]

    def get_queryset(self):
        ensure_default_contract_template()
        queryset = ContractTemplate.objects.all()
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(description__icontains=search)
            )
        return queryset


class ContractTemplateDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ContractTemplateSerializer
    permission_classes = [IsAdminOnly]
    queryset = ContractTemplate.objects.all()


class ContractPreviewInputSerializer(serializers.Serializer):
    template_id = serializers.UUIDField(required=False, allow_null=True)
    rental_order_id = serializers.UUIDField(required=False, allow_null=True)
    content_html = serializers.CharField(required=False, allow_blank=True, default="")
    contract_code = serializers.CharField(required=False, allow_blank=True, default="")
    start_date = serializers.DateField(required=False, allow_null=True)
    end_date = serializers.DateField(required=False, allow_null=True)
    total_value = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True
    )
    deposit_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True
    )
    contract_data = serializers.DictField(required=False, default=dict)


class ContractRenderPreviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ContractPreviewInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        template = None
        if payload.get("template_id"):
            template = ContractTemplate.objects.filter(pk=payload["template_id"]).first()
        if template is None:
            template = ensure_default_contract_template()

        rental_order = None
        if payload.get("rental_order_id"):
            qs = RentalOrder.objects.all()
            if not request.user.is_staff:
                qs = qs.filter(user=request.user)
            rental_order = qs.filter(pk=payload["rental_order_id"]).first()

        deposit_amount = payload.get("deposit_amount")
        if deposit_amount is None and rental_order is not None:
            deposit_amount = (
                rental_order.deposit_amount
                if rental_order.deposit_amount
                else calculate_rental_deposit_amount(rental_order)
            )

        context = build_contract_context(
            rental_order=rental_order,
            contract_data=payload.get("contract_data") or {},
            contract_code=payload.get("contract_code") or "",
            start_date=payload.get("start_date"),
            end_date=payload.get("end_date"),
            total_value=payload.get("total_value"),
            deposit_amount=deposit_amount,
        )
        raw_html = payload.get("content_html") or template.content_html
        rendered_html = render_contract_html(raw_html, context)

        return Response(
            {
                "template_id": str(template.id),
                "template_name": template.name,
                "header_text": template.header_text,
                "footer_text": template.footer_text,
                "repeat_header_footer": template.repeat_header_footer,
                "deposit_amount": str(deposit_amount or "0.00"),
                "deposit_percent": RENTAL_DEPOSIT_PERCENT,
                "rendered_html": rendered_html,
            }
        )
