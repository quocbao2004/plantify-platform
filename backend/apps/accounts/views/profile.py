from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.serializers.user import UserSerializer
from apps.accounts.services.manage_profile import (
    request_phone_change_otp,
    update_profile,
    verify_phone_change_otp,
)


class ProfileUpdateInputSerializer(serializers.Serializer):
    full_name = serializers.CharField(required=False, allow_blank=False)
    phone = serializers.CharField(required=False, allow_blank=False)
    otp_code = serializers.CharField(required=False, allow_blank=True)
    ward_address = serializers.CharField(required=False, allow_blank=True)
    street_address = serializers.CharField(required=False, allow_blank=True)
    id_card = serializers.CharField(required=False, allow_blank=True)


class PhoneOtpRequestInputSerializer(serializers.Serializer):
    new_phone = serializers.CharField(required=False, allow_blank=True)


class PhoneOtpVerifyInputSerializer(serializers.Serializer):
    otp_code = serializers.CharField(required=True, allow_blank=False)


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        input_serializer = ProfileUpdateInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        payload = input_serializer.validated_data
        user = update_profile(
            request.user,
            full_name=payload.get("full_name"),
            phone=payload.get("phone"),
            otp_code=payload.get("otp_code"),
            ward_address=payload.get("ward_address"),
            street_address=payload.get("street_address"),
            id_card=payload.get("id_card"),
        )
        return Response(UserSerializer(user).data)


class ProfilePhoneOtpRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        input_serializer = PhoneOtpRequestInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        result = request_phone_change_otp(
            request.user,
            new_phone=input_serializer.validated_data.get("new_phone") or None,
        )
        return Response(result)


class ProfilePhoneOtpVerifyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        input_serializer = PhoneOtpVerifyInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        result = verify_phone_change_otp(
            request.user,
            otp_code=input_serializer.validated_data["otp_code"],
        )
        return Response(result)
