from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.chat.limits import client_address
from apps.payments.services.rental_payments import start_buyout_payment
from apps.rentals.models import RentalBuyout, RentalContract
from apps.rentals.serializers.buyouts import RentalBuyoutSerializer, RequestBuyoutSerializer
from apps.rentals.services.buyouts import buyout_quote, request_buyout


def _ip(request) -> str:
    address = client_address(request.META)
    return "127.0.0.1" if address == "unknown" else address


class ContractBuyoutView(APIView):
    """GET: giá mua lại từng cây (BR-22) và các lần mua lại; POST: khách chọn cây và cách trả."""
    permission_classes = [permissions.IsAuthenticated]

    def _contract(self, request, pk):
        return generics.get_object_or_404(
            RentalContract.objects.select_related("rental_order"), pk=pk, rental_order__user=request.user
        )

    def get(self, request, pk):
        contract = self._contract(request, pk)
        data = buyout_quote(contract)
        data["buyouts"] = RentalBuyoutSerializer(contract.buyouts.all(), many=True).data
        return Response(data)

    def post(self, request, pk):
        contract = self._contract(request, pk)
        input_ser = RequestBuyoutSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        buyout = request_buyout(
            contract,
            user=request.user,
            asset_ids=input_ser.validated_data["assets"],
            payment_choice=input_ser.validated_data["payment_choice"],
        )
        data = {"buyout": RentalBuyoutSerializer(buyout).data}
        if buyout.status == RentalBuyout.Status.PENDING_PAYMENT:
            data["payment_url"] = start_buyout_payment(buyout, _ip(request))
        return Response(data, status=status.HTTP_201_CREATED)


class BuyoutPayView(APIView):
    """VNPay link again for a buyout still waiting for payment."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        buyout = generics.get_object_or_404(
            RentalBuyout.objects.select_related("contract"), pk=pk, contract__rental_order__user=request.user
        )
        return Response({"payment_url": start_buyout_payment(buyout, _ip(request))})
