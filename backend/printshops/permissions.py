from django.utils.translation import gettext as _
from rest_framework.permissions import BasePermission

from .models import PrintShopMembership


class IsPrintShopMember(BasePermission):
    """Allow access only to authenticated users with an active PrintShopMembership."""

    def has_permission(self, request, view):
        membership = getattr(request, 'printshop_membership', None)
        if not (
            request.user
            and request.user.is_authenticated
            and membership is not None
            and membership.is_active
            and membership.shop.is_active
        ):
            self.message = _("Accès réservé aux membres actifs de l'imprimerie.")
            return False
        return True


class IsPrintShopOwnerOrManager(IsPrintShopMember):
    """Allow access only to shop owners or managers."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.printshop_membership.role not in (
            PrintShopMembership.ROLE_OWNER,
            PrintShopMembership.ROLE_MANAGER,
        ):
            self.message = _("Action réservée au propriétaire ou au responsable de l'imprimerie.")
            return False
        return True


class IsPrintShopOwner(IsPrintShopMember):
    """Allow access only to the shop owner."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.printshop_membership.role != PrintShopMembership.ROLE_OWNER:
            self.message = _("Action réservée au propriétaire de l'imprimerie.")
            return False
        return True
