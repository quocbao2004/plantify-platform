import re

from rest_framework import serializers

from apps.catalog.models import Plants
from apps.consultations.constants import (
    CONSULT_BOT_DETECTED_ERROR,
    CONSULT_INVALID_PHONE_ERROR,
    CONSULT_MIN_FORM_SECONDS,
    CONSULT_MIN_NOTES_LENGTH,
    CONSULT_NOTES_TOO_SHORT_ERROR,
    VN_PHONE_REGEX,
    ConsultationStatus,
    ConsultationTopic,
    LightCondition,
    SpaceType,
)
from apps.consultations.models import ConsultationRequest


def _get_plant_primary_image(plant: Plants | None) -> str | None:
    if plant is None:
        return None
    details = list(plant.details.all())
    if not details:
        return None
    detail = details[0]
    media_items = list(detail.media.all())
    primary = next((m for m in media_items if m.is_primary), None)
    chosen = primary or (media_items[0] if media_items else None)
    return chosen.file_url if chosen else None


class ConsultationCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(min_length=2, max_length=255)
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    topic = serializers.ChoiceField(choices=ConsultationTopic.choices)
    plant = serializers.PrimaryKeyRelatedField(
        queryset=Plants.objects.filter(is_active=True),
        required=False,
        allow_null=True,
        default=None,
    )
    space_type = serializers.ChoiceField(
        choices=SpaceType.choices, required=False, allow_blank=True, default=""
    )
    light_condition = serializers.ChoiceField(
        choices=LightCondition.choices, required=False, allow_blank=True, default=""
    )
    budget_range = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    preferred_contact_time = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    notes = serializers.CharField(max_length=2000)

    # Anti-spam fields (hidden honeypot + form fill duration in seconds)
    website = serializers.CharField(required=False, allow_blank=True, default="", write_only=True)
    form_elapsed_seconds = serializers.IntegerField(
        required=False, min_value=0, default=CONSULT_MIN_FORM_SECONDS, write_only=True
    )

    def validate_phone(self, value: str) -> str:
        clean = value.strip().replace(" ", "")
        if not re.match(VN_PHONE_REGEX, clean):
            raise serializers.ValidationError(CONSULT_INVALID_PHONE_ERROR)
        return clean

    def validate_notes(self, value: str) -> str:
        clean = value.strip()
        if len(clean) < CONSULT_MIN_NOTES_LENGTH:
            raise serializers.ValidationError(CONSULT_NOTES_TOO_SHORT_ERROR)
        return clean

    def validate_website(self, value: str) -> str:
        if value.strip():
            raise serializers.ValidationError(CONSULT_BOT_DETECTED_ERROR)
        return ""

    def validate_form_elapsed_seconds(self, value: int) -> int:
        if value < CONSULT_MIN_FORM_SECONDS:
            raise serializers.ValidationError(CONSULT_BOT_DETECTED_ERROR)
        return value


class ConsultationUserSerializer(serializers.ModelSerializer):
    plant_name = serializers.CharField(source="plant.name", read_only=True, default="")
    plant_slug = serializers.CharField(source="plant.slug", read_only=True, default="")
    plant_image = serializers.SerializerMethodField()
    topic_label = serializers.CharField(source="get_topic_display", read_only=True)
    space_type_label = serializers.CharField(source="get_space_type_display", read_only=True)
    light_condition_label = serializers.CharField(
        source="get_light_condition_display", read_only=True
    )
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = ConsultationRequest
        fields = [
            "id",
            "request_code",
            "customer_name",
            "phone",
            "email",
            "topic",
            "topic_label",
            "plant",
            "plant_name",
            "plant_slug",
            "plant_image",
            "space_type",
            "space_type_label",
            "light_condition",
            "light_condition_label",
            "budget_range",
            "preferred_contact_time",
            "notes",
            "status",
            "status_label",
            "consultation_result",
            "cancel_reason",
            "contacted_at",
            "completed_at",
            "created_at",
            "updated_at",
        ]

    def get_plant_image(self, obj: ConsultationRequest) -> str | None:
        return _get_plant_primary_image(obj.plant)


class ConsultationAdminSerializer(ConsultationUserSerializer):
    assigned_to_name = serializers.SerializerMethodField()

    class Meta(ConsultationUserSerializer.Meta):
        fields = ConsultationUserSerializer.Meta.fields + [
            "assigned_to",
            "assigned_to_name",
            "internal_note",
        ]

    def get_assigned_to_name(self, obj: ConsultationRequest) -> str:
        if obj.assigned_to is None:
            return ""
        return obj.assigned_to.full_name or obj.assigned_to.email


class ConsultationCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class ConsultationAdminUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=ConsultationStatus.choices, required=False)
    consultation_result = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    internal_note = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    cancel_reason = serializers.CharField(max_length=500, required=False, allow_blank=True)
