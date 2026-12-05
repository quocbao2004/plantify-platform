import io
import logging

from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import APIException
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.constants.choices import CareLevel, LightRequirement

from .constants import COLORS, MAX_BUDGET, MODES, PLACEMENT_CHOICES, SORT_CHOICES
from .limits import allow_chat
from .service import answer_chat

logger = logging.getLogger("plantify")
MAX_BODY_BYTES = 32768
MAX_HISTORY_TURNS = 12


class ChatBodyTooLarge(APIException):
    status_code = 413


class ChatJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        body = stream.read(MAX_BODY_BYTES + 1)
        if len(body) > MAX_BODY_BYTES:
            raise ChatBodyTooLarge()
        return super().parse(io.BytesIO(body), media_type, parser_context)


class ChatContextSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=MODES, required=False)
    placement = serializers.ChoiceField(choices=PLACEMENT_CHOICES, required=False)
    light = serializers.ChoiceField(choices=LightRequirement.values, required=False)
    care = serializers.ChoiceField(choices=CareLevel.values, required=False)
    color = serializers.ChoiceField(choices=tuple(COLORS), required=False)
    sort = serializers.ChoiceField(choices=SORT_CHOICES, required=False)
    budget = serializers.IntegerField(min_value=1, max_value=MAX_BUDGET, required=False)
    budget_exclusive = serializers.BooleanField(required=False)
    product_id = serializers.UUIDField(required=False)


class ChatHistoryProductSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField(max_length=200)


class ChatHistoryTurnSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=("user", "assistant"))
    text = serializers.CharField(max_length=2000, allow_blank=True)
    products = ChatHistoryProductSerializer(many=True, required=False, max_length=4)


class ChatRequestSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=500)
    context = ChatContextSerializer(required=False)
    history = ChatHistoryTurnSerializer(many=True, required=False, max_length=50)


class ChatProductSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    variant_id = serializers.UUIDField()
    name = serializers.CharField()
    image_url = serializers.CharField(allow_blank=True)
    price_vnd = serializers.FloatField()
    mode = serializers.ChoiceField(choices=MODES)
    care_level = serializers.ChoiceField(choices=CareLevel.values, allow_blank=True)
    light_requirement = serializers.ChoiceField(choices=LightRequirement.values, allow_blank=True)


class ChatSourceSerializer(serializers.Serializer):
    title = serializers.CharField()
    publisher = serializers.CharField()
    url = serializers.URLField()


class ChatResponseSerializer(serializers.Serializer):
    reply = serializers.CharField()
    products = ChatProductSerializer(many=True)
    context = ChatContextSerializer()
    sources = ChatSourceSerializer(many=True, required=False)


class ChatMessageView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [ChatJSONParser]
    renderer_classes = [JSONRenderer]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response

    def handle_exception(self, exc):
        if isinstance(exc, APIException):
            return Response({"detail": "Yêu cầu chat không hợp lệ."}, status=exc.status_code, exception=True)
        logger.error("Chat request failed (%s)", type(exc).__name__)
        return Response({"detail": "Chat đang bận. Bạn thử lại sau nhé."}, status=500, exception=True)

    @extend_schema(request=ChatRequestSerializer, responses={200: ChatResponseSerializer})
    def post(self, request):
        if not settings.CHAT_ENABLED:
            return Response({"detail": "Tính năng chat đang tạm đóng."}, status=404)
        if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_BODY_BYTES:
            raise ChatBodyTooLarge()
        if not allow_chat(request.META):
            return Response(
                {"detail": "Bạn đã gửi quá nhiều tin nhắn. Vui lòng thử lại sau."},
                status=429,
                headers={"Retry-After": "60"},
            )

        serializer = ChatRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({"detail": "Bạn hãy nhập tin nhắn từ 1 đến 500 ký tự."}, status=400)
        data = serializer.validated_data
        history = data.get("history", [])[-MAX_HISTORY_TURNS:]
        result = answer_chat(data["message"], data.get("context", {}), history)
        return Response(ChatResponseSerializer(result).data)
