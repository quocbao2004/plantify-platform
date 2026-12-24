from django.urls import path
from apps.payments.services.refunds import ACTIONS as REFUND_ACTIONS
from apps.orders.views import (
    CustomerCancelOrderView,
    CustomerSwitchToCodView,
    PurchaseOrderListCreateView,
    PurchaseOrderDetailView,
    PurchaseOrderDetailItemListCreateView,
    CancelRefundAccountView,
    CancelRefundView,
    ReturnProofUploadView,
    ReturnRequestListCreateView,
    ReturnRequestDetailView,
    ShipmentAutoAssignView,
    ShipmentDetailView,
    ShipmentListCreateView,
    ShipmentAcceptView,
    ShipmentStartDeliveryView,
    ShipmentSubmitPODView,
    ShipperListView,
)
from apps.orders.views.checkout import CartQuoteView, CheckoutView
from apps.orders.views.customer_delivery import DeliverySupportView, PurchaseDeliveryConfirmView

app_name = "orders"

urlpatterns = [
    path("cart/quote/", CartQuoteView.as_view(), name="cart-quote"),
    path("checkout/", CheckoutView.as_view(), name="checkout"),

    # Purchase Orders (Customer & Staff)
    path("purchase-orders/", PurchaseOrderListCreateView.as_view(), name="purchase-order-list"),
    path("purchase-orders/<uuid:pk>/", PurchaseOrderDetailView.as_view(), name="purchase-order-detail"),
    path("purchase-orders/<uuid:pk>/cancel/", CustomerCancelOrderView.as_view(), name="purchase-order-cancel"),
    path("purchase-orders/<uuid:pk>/switch-to-cod/", CustomerSwitchToCodView.as_view(), name="purchase-order-switch-cod"),
    path("purchase-orders/<uuid:pk>/delivery/confirm/", PurchaseDeliveryConfirmView.as_view(), name="purchase-delivery-confirm"),
    path("purchase-orders/<uuid:pk>/delivery/support/", DeliverySupportView.as_view(), {"order_kind": "purchase"}, name="purchase-delivery-support"),
    path("purchase-order-details/", PurchaseOrderDetailItemListCreateView.as_view(), name="purchase-order-detail-items"),

    # Admin Aliases
    path("admin/orders/", PurchaseOrderListCreateView.as_view(), name="admin-order-list"),
    path("admin/orders/<uuid:pk>/", PurchaseOrderDetailView.as_view(), name="admin-order-detail"),

    # Return & Exchange Requests
    path("return-requests/", ReturnRequestListCreateView.as_view(), name="return-request-list"),
    path("return-requests/upload-proof/", ReturnProofUploadView.as_view(), name="return-proof-upload"),
    path("return-requests/<uuid:pk>/", ReturnRequestDetailView.as_view(), name="return-request-detail"),
    path(
        "return-requests/<uuid:pk>/refund-account/", CancelRefundAccountView.as_view(), name="cancel-refund-account"
    ),
    *(
        path(
            f"admin/returns/<uuid:pk>/refund/{action}/",
            CancelRefundView.as_view(),
            {"action": action},
            name=f"cancel-refund-{action}",
        )
        for action in REFUND_ACTIONS
    ),
    path("admin/returns/", ReturnRequestListCreateView.as_view(), name="admin-return-list"),
    path("admin/returns/<uuid:pk>/", ReturnRequestDetailView.as_view(), name="admin-return-detail"),

    # Shipments & Logistics Dispatch
    path("shipments/", ShipmentListCreateView.as_view(), name="shipment-list"),
    path("shipments/<uuid:pk>/", ShipmentDetailView.as_view(), name="shipment-detail"),
    path("shipments/<uuid:pk>/accept/", ShipmentAcceptView.as_view(), name="shipment-accept"),
    path("shipments/<uuid:pk>/start/", ShipmentStartDeliveryView.as_view(), name="shipment-start"),
    path("shipments/<uuid:pk>/submit-pod/", ShipmentSubmitPODView.as_view(), name="shipment-submit-pod"),
    path("admin/shipments/", ShipmentListCreateView.as_view(), name="admin-shipment-list"),
    path("admin/shipments/auto-assign/", ShipmentAutoAssignView.as_view(), name="admin-shipment-auto-assign"),
    path("admin/shipments/<uuid:pk>/", ShipmentDetailView.as_view(), name="admin-shipment-detail"),
    path("admin/shippers/", ShipperListView.as_view(), name="admin-shipper-list"),
]
