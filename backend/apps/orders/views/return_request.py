import os
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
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


class ReturnRequestListCreateView(generics.ListCreateAPIView):
    serializer_class = ReturnRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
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

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class ReturnRequestDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = ReturnRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return (
                ReturnRequest.objects.all()
                .select_related("user", "order", "order_detail__plant_detail__plant")
                .prefetch_related("order_detail__plant_detail__media")
            )
        return (
            ReturnRequest.objects.filter(user=user)
            .select_related("user", "order", "order_detail__plant_detail__plant")
            .prefetch_related("order_detail__plant_detail__media")
        )


class ReturnProofUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        file_obj = request.FILES.get("file") or request.FILES.get("image")
        if not file_obj:
            return Response(
                {"error": RETURN_PROOF_MISSING_ERROR},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ext = os.path.splitext(file_obj.name)[1].lower()
        if ext not in RETURN_PROOF_ALLOWED_EXTENSIONS:
            return Response(
                {"error": RETURN_PROOF_INVALID_EXT_ERROR},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if file_obj.size > RETURN_PROOF_MAX_BYTES:
            return Response(
                {"error": RETURN_PROOF_TOO_LARGE_ERROR},
                status=status.HTTP_400_BAD_REQUEST,
            )

        unique_filename = f"{RETURN_PROOF_UPLOAD_PREFIX}/{uuid.uuid4().hex}{ext}"
        saved_name = default_storage.save(unique_filename, ContentFile(file_obj.read()))
        relative_url = f"{settings.MEDIA_URL}{saved_name}"
        full_url = request.build_absolute_uri(relative_url)

        return Response(
            {
                "success": True,
                "url": full_url,
                "relative_url": relative_url,
                "filename": file_obj.name,
            },
            status=status.HTTP_201_CREATED,
        )
