from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.common.pagination.standard import StandardResultsSetPagination
from apps.consultations.constants import ConsultationStatus
from apps.consultations.models import ConsultationRequest
from apps.consultations.serializers import (
    ConsultationAdminSerializer,
    ConsultationAdminUpdateSerializer,
    ConsultationCancelSerializer,
    ConsultationCreateSerializer,
    ConsultationUserSerializer,
)
from apps.consultations.services import (
    cancel_my_consultation,
    create_consultation,
    enforce_consultation_rate_limit,
    update_consultation_by_admin,
)


class ConsultationCreateView(APIView):
    """Public endpoint allowing both guests and logged-in users to submit a consultation request."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        enforce_consultation_rate_limit(request.META)
        serializer = ConsultationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        consultation = create_consultation(
            validated_data=serializer.validated_data,
            user=request.user,
        )
        return Response(
            ConsultationUserSerializer(consultation).data,
            status=status.HTTP_201_CREATED,
        )


class MyConsultationListView(APIView):
    """Authenticated user's own consultation request history."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = (
            ConsultationRequest.objects.filter(user=request.user)
            .select_related("plant")
            .prefetch_related("plant__details__media")
            .order_by("-created_at")
        )
        status_filter = request.query_params.get("status", "").strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = ConsultationUserSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class MyConsultationCancelView(APIView):
    """Allow an authenticated user to cancel their own pending consultation request."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        get_object_or_404(ConsultationRequest, pk=pk, user=request.user)
        serializer = ConsultationCancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        consultation = cancel_my_consultation(
            consultation_id=pk,
            user=request.user,
            reason=serializer.validated_data.get("reason", ""),
        )
        return Response(
            ConsultationUserSerializer(consultation).data,
            status=status.HTTP_200_OK,
        )


class AdminConsultationListView(APIView):
    """Admin paginated list of all consultation requests with filters."""

    permission_classes = [IsAdminOnly]

    def get(self, request):
        queryset = (
            ConsultationRequest.objects.select_related("user", "plant", "assigned_to")
            .prefetch_related("plant__details__media")
            .order_by("-created_at")
        )

        status_filter = request.query_params.get("status", "").strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        topic_filter = request.query_params.get("topic", "").strip()
        if topic_filter:
            queryset = queryset.filter(topic=topic_filter)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(request_code__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(phone__icontains=search)
                | Q(email__icontains=search)
                | Q(notes__icontains=search)
            )

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = ConsultationAdminSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AdminConsultationSummaryView(APIView):
    """Summary counts by status for Admin Consultations page."""

    permission_classes = [IsAdminOnly]

    def get(self, request):
        counts = ConsultationRequest.objects.aggregate(
            total=Count("id"),
            pending=Count("id", filter=Q(status=ConsultationStatus.PENDING)),
            in_progress=Count("id", filter=Q(status=ConsultationStatus.IN_PROGRESS)),
            completed=Count("id", filter=Q(status=ConsultationStatus.COMPLETED)),
            cancelled=Count("id", filter=Q(status=ConsultationStatus.CANCELLED)),
        )
        return Response(counts, status=status.HTTP_200_OK)


class AdminConsultationDetailView(APIView):
    """Admin update consultation status, result, and internal note."""

    permission_classes = [IsAdminOnly]

    def patch(self, request, pk):
        get_object_or_404(ConsultationRequest, pk=pk)
        serializer = ConsultationAdminUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        consultation = update_consultation_by_admin(
            consultation_id=pk,
            actor=request.user,
            status=serializer.validated_data.get("status"),
            consultation_result=serializer.validated_data.get("consultation_result"),
            internal_note=serializer.validated_data.get("internal_note"),
            cancel_reason=serializer.validated_data.get("cancel_reason"),
        )
        return Response(
            ConsultationAdminSerializer(consultation).data,
            status=status.HTTP_200_OK,
        )
