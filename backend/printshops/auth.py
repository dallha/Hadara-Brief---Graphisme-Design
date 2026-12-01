import uuid

from django.contrib.auth import authenticate, get_user_model
from django.core import signing
from django.core.cache import cache
from django.utils.translation import gettext as _
from rest_framework import status
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PrintBranch, PrintShopMembership

AUTH_TOKEN_SALT = 'printshops.auth.token'
AUTH_TOKEN_MAX_AGE = 60 * 60 * 24 * 7  # 7 days
_REVOKED_CACHE_PREFIX = 'printshops_revoked_jti_'


def issue_auth_token(user, membership: PrintShopMembership) -> str:
    """Issue a signed token scoped to a user and PrintShopMembership."""
    payload = {
        'uid': user.pk,
        'shop_id': str(membership.shop_id),
        'membership_id': str(membership.id),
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

        payload = decode_auth_token(token)
        User = get_user_model()
        try:
            user = User.objects.get(pk=payload.get('uid'), is_active=True)
        except User.DoesNotExist as exc:
            raise AuthenticationFailed(_("Utilisateur introuvable ou inactif.")) from exc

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
        if user is None or not user.is_active:
            return Response(
                {'detail': _("Identifiants invalides.")},
                status=status.HTTP_401_UNAUTHORIZED,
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

        branches = PrintBranch.objects.filter(shop=membership.shop).order_by('name')
        return Response(
            {
                'user': _serialize_user(request.user),
                'membership': _serialize_membership(membership),
                'shop': _serialize_shop(membership.shop),
                'branches': [_serialize_branch(b) for b in branches],
            },
            status=status.HTTP_200_OK,
        )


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
