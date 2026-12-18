from django.utils import timezone
from rest_framework import generics, permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import Notification

LIST_SIZE = 30


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "link", "read_at", "created_at"]
        read_only_fields = fields


class NotificationListView(APIView):
    """30 thông báo mới nhất của người đang đăng nhập và số chưa đọc."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        mine = Notification.objects.filter(user=request.user)
        return Response(
            {
                "unread_count": mine.filter(read_at__isnull=True).count(),
                "results": NotificationSerializer(mine[:LIST_SIZE], many=True).data,
            }
        )


class NotificationReadView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        notification = generics.get_object_or_404(Notification, pk=pk, user=request.user)
        if notification.read_at is None:
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at", "updated_at"])
        return Response(NotificationSerializer(notification).data)


class NotificationReadAllView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        now = timezone.now()
        updated = Notification.objects.filter(user=request.user, read_at__isnull=True).update(read_at=now, updated_at=now)
        return Response({"updated": updated})
