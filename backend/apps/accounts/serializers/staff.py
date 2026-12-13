from rest_framework import serializers
from apps.accounts.models import Staff
from .user import UserSerializer


class StaffSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Staff
        fields = [
            "id",
            "user",
            "staff_code",
            "department",
            "position",
            "is_available",
            "service_areas",
            "max_daily_tasks",
            "last_assigned_at",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "staff_code", "last_assigned_at", "created_at", "updated_at"]

    def validate_max_daily_tasks(self, value):
        if value < 1 or value > 50:
            raise serializers.ValidationError("Số công việc tối đa mỗi ngày phải từ 1 đến 50.")
        return value

    def validate_service_areas(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Danh sách khu vực phải là mảng chuỗi.")
        return [str(item).strip() for item in value if str(item).strip()]
