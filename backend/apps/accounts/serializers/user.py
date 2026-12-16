from rest_framework import serializers
from apps.accounts.constants import UserRole
from apps.accounts.models import User


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "phone",
            "ward_address",
            "street_address",
            "address",
            "id_card",
            "role",
            "is_active",
            "date_joined",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "email", "role", "is_active", "date_joined", "created_at", "updated_at"]


class AdminCreateUserSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    full_name = serializers.CharField(min_length=2, max_length=255)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, allow_null=True, default="")
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    role = serializers.ChoiceField(choices=UserRole.choices, default=UserRole.CUSTOMER)
    is_active = serializers.BooleanField(default=True)
