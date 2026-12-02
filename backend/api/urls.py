from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    BriefViewSet, TemplateViewSet, PortfolioItemViewSet, StoreProductViewSet,
    chat_api_view, ocr_correct_api_view,
    ClientViewSet, BillingDocumentViewSet, PaymentViewSet,
)

router = DefaultRouter()
router.register(r'briefs', BriefViewSet)
router.register(r'templates', TemplateViewSet)
router.register(r'portfolio', PortfolioItemViewSet)
router.register(r'store/products', StoreProductViewSet)
router.register(r'billing/clients', ClientViewSet)
router.register(r'billing/documents', BillingDocumentViewSet)
router.register(r'billing/payments', PaymentViewSet)

from .auth_views import AdminLoginView, AdminVerifyView, ClientLoginView
from .telegram_bot import telegram_webhook_view

urlpatterns = [
    path('', include(router.urls)),
    path('chat/', chat_api_view, name='chat-api'),
    path('ocr-correct/', ocr_correct_api_view, name='ocr-correct-api'),
    path('telegram/webhook/', telegram_webhook_view, name='telegram-webhook'),
    path('auth/login/', AdminLoginView.as_view(), name='auth-login'),
    path('auth/verify/', AdminVerifyView.as_view(), name='auth-verify'),
    path('auth/client/login/', ClientLoginView.as_view(), name='auth-client-login'),
]
