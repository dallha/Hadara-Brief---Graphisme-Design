import os
import uuid

from django.contrib.auth import authenticate, get_user_model
from django.core import signing
from django.core.cache import cache
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from django.utils.translation import gettext as _
from rest_framework import status
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PrintBranch, PrintShop, PrintShopMembership

AUTH_TOKEN_SALT = 'printshops.auth.token'
AUTH_TOKEN_MAX_AGE = 60 * 60 * 24 * 7  # 7 days
_REVOKED_CACHE_PREFIX = 'printshops_revoked_jti_'
_ADMIN_SIGNER = TimestampSigner()


def _is_env_admin_credentials(username: str, password: str) -> bool:
    admin_username = os.getenv('ADMIN_USERNAME')
    admin_password = os.getenv('ADMIN_PASSWORD')
    if not admin_password:
        return False
    is_valid_user = (
        (admin_username and username.lower() == admin_username.lower())
        or username.lower() == 'admin'
    )
    return bool(is_valid_user and password == admin_password)


def _get_or_create_super_admin_user():
    User = get_user_model()
    user = User.objects.filter(is_superuser=True, is_active=True).order_by('id').first()
    if user is None:
        user, _created = User.objects.get_or_create(
            username='admin',
            defaults={'is_staff': True, 'is_superuser': True, 'is_active': True},
        )
        if not user.is_superuser or not user.is_active:
            user.is_staff = True
            user.is_superuser = True
            user.is_active = True
            user.save(update_fields=['is_staff', 'is_superuser', 'is_active'])
    return user


def _resolve_super_admin_membership(user, shop_id=None) -> PrintShopMembership:
    qs = PrintShop.objects.filter(is_active=True).order_by('created_at')
    shop = qs.filter(pk=shop_id).first() if shop_id else None
    if shop is None:
        shop = qs.first()
    if shop is None:
        raise AuthenticationFailed(_("Aucune imprimerie active disponible."))
    existing = (
        PrintShopMembership.objects.select_related('shop', 'branch', 'user')
        .filter(user=user, shop=shop, is_active=True)
        .first()
    )
    if existing is not None:
        return existing
    return PrintShopMembership(
        id=uuid.UUID(int=0),
        user=user,
        shop=shop,
        branch=None,
        role=PrintShopMembership.ROLE_OWNER,
        is_active=True,
    )


def issue_auth_token(user, membership: PrintShopMembership, super_admin: bool = False) -> str:
    """Issue a signed token scoped to a user and PrintShopMembership."""
    payload = {
        'uid': user.pk,
        'shop_id': str(membership.shop_id),
        'membership_id': str(membership.id),
        'super_admin': bool(super_admin),
        'jti': uuid.uuid4().hex,
    }
    return signing.dumps(payload, salt=AUTH_TOKEN_SALT)


def decode_auth_token(token: str) -> dict:
    """Verify and decode a signed printshop auth token."""
    try:
        payload = signing.loads(token, salt=AUTH_TOKEN_SALT, max_age=AUTH_TOKEN_MAX_AGE)
    except signing.SignatureExpired as exc:
        raise AuthenticationFailed(_("Votre session a expiré. Veuillez vous reconnecter.")) from exc
    except signing.BadSignature as exc:
        raise AuthenticationFailed(_("Jeton d'authentification invalide.")) from exc

    jti = payload.get('jti')
    if jti and cache.get(f'{_REVOKED_CACHE_PREFIX}{jti}'):
        raise AuthenticationFailed(_("Cette session a été déconnectée."))
    return payload


def revoke_auth_token(token: str) -> None:
    """Revoke a signed token by placing its jti in cache."""
    if not token:
        return
    try:
        payload = signing.loads(token, salt=AUTH_TOKEN_SALT, max_age=AUTH_TOKEN_MAX_AGE)
    except signing.BadSignature:
        return
    jti = payload.get('jti')
    if jti:
        cache.set(f'{_REVOKED_CACHE_PREFIX}{jti}', True, timeout=AUTH_TOKEN_MAX_AGE)


def _extract_bearer_token(request) -> str | None:
    auth_header = request.META.get('HTTP_AUTHORIZATION', '')
    if not auth_header:
        return None
    parts = auth_header.split(None, 1)
    if len(parts) != 2:
        return None
    scheme, token = parts[0].lower(), parts[1].strip()
    if scheme not in ('bearer', 'token') or not token:
        return None
    return token


class PrintShopTokenAuthentication(BaseAuthentication):
    """DRF authentication verifying signed tokens and binding request.printshop."""

    keyword = 'Bearer'

    def authenticate_header(self, request):
        return self.keyword

    def authenticate(self, request):
        token = _extract_bearer_token(request)
        if token is None:
            return None

        requested_shop_id = request.headers.get('X-PrintShop-Id') or request.GET.get('shop_id')

        # 1. Accept global Super Admin token from /admin (hadara_admin_token)
        try:
            if _ADMIN_SIGNER.unsign(token, max_age=7200) == 'admin_user':
                user = _get_or_create_super_admin_user()
                membership = _resolve_super_admin_membership(user, requested_shop_id)
                request.printshop_membership = membership
                request.printshop = membership.shop
                request.printshop_token = token
                request.is_printshop_super_admin = True
                return (user, membership)
        except (BadSignature, SignatureExpired):
            pass

        # 2. Standard GraphistePrint token
        payload = decode_auth_token(token)
        User = get_user_model()
        try:
            user = User.objects.get(pk=payload.get('uid'), is_active=True)
        except User.DoesNotExist as exc:
            raise AuthenticationFailed(_("Utilisateur introuvable ou inactif.")) from exc

        is_super = bool(payload.get('super_admin')) and bool(user.is_superuser)
        if is_super:
            membership = _resolve_super_admin_membership(
                user, requested_shop_id or payload.get('shop_id')
            )
        else:
            membership = (
                PrintShopMembership.objects.select_related('shop', 'branch', 'user')
                .filter(
                    user=user,
                    shop_id=payload.get('shop_id'),
                    is_active=True,
                    shop__is_active=True,
                )
                .first()
            )
            if membership is None:
                raise AuthenticationFailed(_("Aucun accès imprimerie actif pour ce compte."))

        request.printshop_membership = membership
        request.printshop = membership.shop
        request.printshop_token = token
        request.is_printshop_super_admin = is_super
        return (user, membership)


def _serialize_user(user) -> dict:
    return {
        'id': user.pk,
        'username': user.username,
        'email': user.email,
        'first_name': user.first_name,
        'last_name': user.last_name,
    }


def _serialize_membership(membership: PrintShopMembership) -> dict:
    return {
        'id': str(membership.id),
        'role': membership.role,
        'role_display': membership.get_role_display(),
        'is_active': membership.is_active,
        'shop_id': str(membership.shop_id),
        'shop_name': membership.shop.name,
        'shop_slug': membership.shop.slug,
        'branch_id': str(membership.branch_id) if membership.branch_id else None,
        'branch_name': membership.branch.name if membership.branch else None,
    }


def _serialize_shop(shop) -> dict:
    return {
        'id': str(shop.id),
        'name': shop.name,
        'slug': shop.slug,
        'email': shop.email,
        'phone': shop.phone,
        'address': shop.address,
        'currency': shop.currency,
        'default_language': shop.default_language,
        'accepted_formats': shop.accepted_formats,
        'max_file_size_mb': shop.max_file_size_mb,
    }


def _serialize_branch(branch: PrintBranch) -> dict:
    return {
        'id': str(branch.id),
        'name': branch.name,
        'slug': branch.slug,
        'address': branch.address,
        'phone': branch.phone,
        'opening_hours': branch.opening_hours,
        'available_options': branch.available_options,
        'is_active': branch.is_active,
    }


class PrintShopLoginView(APIView):
    """POST /api/printshops/auth/login/ — Authenticate printer staff and return signed token."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        requested_shop_id = request.data.get('shop_id')

        if not username or not password:
            return Response(
                {'detail': _("Le nom d'utilisateur et le mot de passe sont requis.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(request=request, username=username, password=password)
        if (user is None or not user.is_active) and _is_env_admin_credentials(username, password):
            user = _get_or_create_super_admin_user()

        if user is None or not user.is_active:
            return Response(
                {'detail': _("Identifiants invalides.")},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if user.is_superuser:
            active_membership = _resolve_super_admin_membership(user, requested_shop_id)
            token = issue_auth_token(user, active_membership, super_admin=True)
            branches = PrintBranch.objects.filter(shop=active_membership.shop).order_by('name')
            all_shops = PrintShop.objects.filter(is_active=True).order_by('created_at')
            return Response(
                {
                    'token': token,
                    'is_super_admin': True,
                    'user': _serialize_user(user),
                    'membership': _serialize_membership(active_membership),
                    'memberships': [_serialize_membership(active_membership)],
                    'shop': _serialize_shop(active_membership.shop),
                    'shops': [_serialize_shop(s) for s in all_shops],
                    'branches': [_serialize_branch(b) for b in branches],
                },
                status=status.HTTP_200_OK,
            )

        memberships = list(
            PrintShopMembership.objects.select_related('shop', 'branch')
            .filter(user=user, is_active=True, shop__is_active=True)
            .order_by('created_at')
        )
        if not memberships:
            return Response(
                {'detail': _("Aucun accès imprimerie actif trouvé pour cet utilisateur.")},
                status=status.HTTP_403_FORBIDDEN,
            )

        active_membership = memberships[0]
        if requested_shop_id:
            matched = next(
                (m for m in memberships if str(m.shop_id) == str(requested_shop_id)), None
            )
            if matched is None:
                return Response(
                    {'detail': _("Vous n'avez pas accès à cette imprimerie.")},
                    status=status.HTTP_403_FORBIDDEN,
                )
            active_membership = matched

        token = issue_auth_token(user, active_membership)
        branches = PrintBranch.objects.filter(shop=active_membership.shop).order_by('name')

        return Response(
            {
                'token': token,
                'user': _serialize_user(user),
                'membership': _serialize_membership(active_membership),
                'memberships': [_serialize_membership(m) for m in memberships],
                'shop': _serialize_shop(active_membership.shop),
                'branches': [_serialize_branch(b) for b in branches],
            },
            status=status.HTTP_200_OK,
        )


class PrintShopMeView(APIView):
    """GET /api/printshops/auth/me/ — Return current authenticated user, membership, shop, branches."""

    authentication_classes = [PrintShopTokenAuthentication]

    def get(self, request):
        membership = getattr(request, 'printshop_membership', None)
        if membership is None:
            return Response(
                {'detail': _("Authentification requise.")},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        is_super = bool(getattr(request, 'is_printshop_super_admin', False) or getattr(request.user, 'is_superuser', False))
        branches = PrintBranch.objects.filter(shop=membership.shop).order_by('name')
        payload = {
            'is_super_admin': is_super,
            'user': _serialize_user(request.user),
            'membership': _serialize_membership(membership),
            'shop': _serialize_shop(membership.shop),
            'branches': [_serialize_branch(b) for b in branches],
        }
        if is_super:
            all_shops = PrintShop.objects.filter(is_active=True).order_by('created_at')
            payload['shops'] = [_serialize_shop(s) for s in all_shops]
        return Response(payload, status=status.HTTP_200_OK)


class PrintShopLogoutView(APIView):
    """POST /api/printshops/auth/logout/ — Revoke current signed auth token."""

    authentication_classes = [PrintShopTokenAuthentication]

    def post(self, request):
        token = getattr(request, 'printshop_token', None) or _extract_bearer_token(request)
        if token:
            revoke_auth_token(token)
        return Response(
            {'detail': _("Déconnexion réussie.")},
            status=status.HTTP_200_OK,
        )
