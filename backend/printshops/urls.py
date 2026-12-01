from django.urls import path

from .auth import PrintShopLoginView, PrintShopLogoutView, PrintShopMeView
from .views import (
    BranchDetailUpdateView,
    BranchListCreateView,
    FileDownloadUrlView,
    FileDownloadView,
    OrderDetailView,
    OrderListView,
    OrderQuoteCreateView,
    OrderTransitionView,
    OrderWhatsAppLinkView,
    PublicBranchDetailView,
    PublicBranchOrderCreateView,
    PublicOrderQuoteResponseView,
    PublicOrderTrackingView,
    QuoteConvertToInvoiceView,
    TeamListManageView,
)

urlpatterns = [
    # Auth
    path('auth/login/', PrintShopLoginView.as_view(), name='printshop-auth-login'),
    path('auth/me/', PrintShopMeView.as_view(), name='printshop-auth-me'),
    path('auth/logout/', PrintShopLogoutView.as_view(), name='printshop-auth-logout'),

    # Public QR / Client Tracking
    path('public/branches/<slug:slug>/', PublicBranchDetailView.as_view(), name='printshop-public-branch'),
    path('public/branches/<slug:slug>/orders/', PublicBranchOrderCreateView.as_view(), name='printshop-public-order-create'),
    path('public/orders/<str:reference>/', PublicOrderTrackingView.as_view(), name='printshop-public-order-tracking'),
    path('public/orders/<str:reference>/quote-response/', PublicOrderQuoteResponseView.as_view(), name='printshop-public-quote-response'),

    # Protected Printer Dashboard
    path('branches/', BranchListCreateView.as_view(), name='printshop-branches'),
    path('branches/<uuid:branch_id>/', BranchDetailUpdateView.as_view(), name='printshop-branch-detail'),
    path('orders/', OrderListView.as_view(), name='printshop-orders'),
    path('orders/<uuid:order_id>/', OrderDetailView.as_view(), name='printshop-order-detail'),
    path('orders/<uuid:order_id>/transition/', OrderTransitionView.as_view(), name='printshop-order-transition'),
    path('orders/<uuid:order_id>/whatsapp-link/', OrderWhatsAppLinkView.as_view(), name='printshop-order-whatsapp'),
    path('orders/<uuid:order_id>/quotes/', OrderQuoteCreateView.as_view(), name='printshop-order-quote-create'),
    path('quotes/<uuid:quote_id>/convert-to-invoice/', QuoteConvertToInvoiceView.as_view(), name='printshop-quote-convert-invoice'),
    path('files/<uuid:file_id>/download-url/', FileDownloadUrlView.as_view(), name='printshop-file-download-url'),
    path('files/<uuid:file_id>/download/', FileDownloadView.as_view(), name='printshop-file-download'),
    path('team/', TeamListManageView.as_view(), name='printshop-team'),
]
