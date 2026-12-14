import os
import uuid

from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.constants.returns import (
    RETURN_PROOF_ALLOWED_EXTENSIONS,
    RETURN_PROOF_INVALID_EXT_ERROR,
    RETURN_PROOF_MAX_BYTES,
    RETURN_PROOF_MISSING_ERROR,
    RETURN_PROOF_TOO_LARGE_ERROR,
    RETURN_PROOF_UPLOAD_PREFIX,
)
from apps.orders.models import ReturnRequest
from apps.orders.serializers import ReturnRequestSerializer
from apps.orders.serializers.return_request import return_proof_url


class ReturnRequestListCreateView(generics.ListCreateAPIView):
    serializer_class = ReturnRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff and self.request.query_params.get("mine") != "true":
            queryset = (
                ReturnRequest.objects.all()
                .select_related("user", "order", "order_detail__plant_detail__plant")
                .prefetch_related("order_detail__plant_detail__media")
            )
        else:
            queryset = (
                ReturnRequest.objects.filter(user=user)
                .select_related("user", "order", "order_detail__plant_detail__plant")
                .prefetch_related("order_detail__plant_detail__media")
            )

        # Search filter
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(return_code__icontains=search)
                | Q(order__order_code__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(customer_notes__icontains=search)
                | Q(admin_notes__icontains=search)
            )

        # Status filter
        status_param = self.request.query_params.get("status", "").strip()
        if status_param and status_param.upper() != "ALL":
            queryset = queryset.filter(status=status_param.upper())

        # Request type filter
        type_param = self.request.query_params.get("request_type", "").strip()
        if type_param and type_param.upper() != "ALL":
            queryset = queryset.filter(request_type=type_param.upper())

        # Ordering
        ordering = self.request.query_params.get("ordering", "-created_at")
        if ordering:
            queryset = queryset.order_by(ordering)

        return queryset

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class ReturnRequestDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = ReturnRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = (
            ReturnRequest.objects.select_related("user", "order", "order_detail__plant_detail__plant")
            .prefetch_related("order_detail__plant_detail__media")
        )
        if not self.request.user.is_staff:
            queryset = queryset.filter(user=self.request.user)
        if self.request.method not in permissions.SAFE_METHODS:
            queryset = queryset.select_for_update(of=("self",))
        return queryset

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)


class ReturnProofUploadView(APIView):
    """Khách tải ảnh bằng chứng trước khi gửi yêu cầu đổi trả."""

    parser_classes = [MultiPartParser]
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            raise serializers.ValidationError({"file": RETURN_PROOF_MISSING_ERROR})
        ext = os.path.splitext(file_obj.name)[1].lower()
        if ext not in RETURN_PROOF_ALLOWED_EXTENSIONS:
            raise serializers.ValidationError({"file": RETURN_PROOF_INVALID_EXT_ERROR})
        if file_obj.size > RETURN_PROOF_MAX_BYTES:
            raise serializers.ValidationError({"file": RETURN_PROOF_TOO_LARGE_ERROR})

        filename = f"{uuid.uuid4().hex}{ext}"
        default_storage.save(f"{RETURN_PROOF_UPLOAD_PREFIX}/{filename}", file_obj)
        return Response({"url": return_proof_url(request, filename)}, status=status.HTTP_201_CREATED)
