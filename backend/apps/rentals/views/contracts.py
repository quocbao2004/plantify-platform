from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.rentals.constants.contracts import (
    CONTRACT_COMPONENTS,
    CONTRACT_FIELD_GROUPS,
    TEMPLATE_DEFAULT_DELETE_ERROR,
    TEMPLATE_IN_USE_ERROR,
)
from apps.rentals.models import ContractTemplate, LessorProfile, RentalContract
from apps.rentals.permissions import IsRentalAdmin, is_rental_admin
from apps.rentals.serializers import (
    ContractPreviewSerializer,
    ContractTemplateListSerializer,
    ContractTemplateSerializer,
    LessorProfileSerializer,
)
from apps.rentals.services.contract_signing import document_version
from apps.rentals.services.contract_documents import (
    render_contract_document,
    render_saved_contract,
)
from config.exceptions import ConflictError


class ContractFieldListView(APIView):
    """Dynamic fields and components the contract editor can insert."""

    permission_classes = [IsRentalAdmin]

    def get(self, request):
        groups = [
            {
                "key": group["key"],
                "label": group["label"],
                "fields": [
                    {"key": key, "label": label, "type": field_type}
                    for key, label, field_type in group["fields"]
                ],
            }
            for group in CONTRACT_FIELD_GROUPS
        ]
        components = [{"key": key, "label": label} for key, label in CONTRACT_COMPONENTS]
        return Response({"groups": groups, "components": components})


class ContractTemplateListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsRentalAdmin]
    queryset = ContractTemplate.objects.all()
    filterset_fields = ["kind"]
    search_fields = ["name"]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ContractTemplateSerializer
        return ContractTemplateListSerializer


class ContractTemplateDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsRentalAdmin]
    queryset = ContractTemplate.objects.all()
    serializer_class = ContractTemplateSerializer

    def perform_destroy(self, instance):
        if instance.is_default:
            raise ConflictError(TEMPLATE_DEFAULT_DELETE_ERROR)
        try:
            instance.delete()
        except ProtectedError as error:
            raise ConflictError(TEMPLATE_IN_USE_ERROR) from error


class LessorProfileView(APIView):
    """The store's own details, printed as Bên A on every contract."""

    permission_classes = [IsRentalAdmin]

    def get(self, request):
        return Response(LessorProfileSerializer(LessorProfile.objects.first() or LessorProfile()).data)

    def put(self, request):
        serializer = LessorProfileSerializer(LessorProfile.objects.first(), data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ContractPreviewView(APIView):
    """Render unsaved editor content with the form's data."""

    permission_classes = [IsRentalAdmin]

    def post(self, request):
        serializer = ContractPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(
            render_contract_document(
                serializer.to_contract_data(),
                data["content"],
                header=data.get("header"),
                footer=data.get("footer"),
                repeat_header=data["repeat_header"],
                repeat_footer=data["repeat_footer"],
            )
        )


class RentalContractDocumentView(APIView):
    """Printable document of a saved contract, for admins and the customer who rents."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        contracts = RentalContract.objects.select_related("rental_order", "header", "footer")
        if not is_rental_admin(request.user):
            contracts = contracts.filter(rental_order__user=request.user)
        contract = get_object_or_404(contracts, pk=pk)
        document = render_saved_contract(contract)
        return Response({**document, "version": document_version(contract)})
