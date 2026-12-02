import re
import uuid
from decimal import Decimal
from urllib.parse import quote as urlquote

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse
from django.utils.translation import gettext as _
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from api.models import BillingDocument, BillingLine, Client

from .auth import PrintShopTokenAuthentication
from .models import (
    PrintBranch,
    PrintOrder,
    PrintOrderFile,
    PrintOrderItem,
    PrintOrderStatusHistory,
    PrintQuote,
    PrintQuoteItem,
    PrintShopMembership,
)
from .permissions import (
    IsPrintShopMember,
    IsPrintShopOwner,
    IsPrintShopOwnerOrManager,
)
from .serializers import (
    OrderTransitionSerializer,
    PrintBranchManageSerializer,
    PrintOrderDashboardListSerializer,
    PrintOrderDashboardSerializer,
    PrintOrderFileMetadataSerializer,
    PrintOrderItemSerializer,
    PrintOrderStatusHistorySerializer,
    PrintQuoteCreateSerializer,
    PrintQuoteSerializer,
    PrintShopMembershipSerializer,
    PublicOrderCreateSerializer,
)
from .storage import (
    DEFAULT_DOWNLOAD_TOKEN_MAX_AGE,
    DownloadTokenError,
    FileValidationError,
    default_private_storage,
    generate_download_token,
    verify_download_token,
)


def _get_public_order_or_404(reference: str, raw_token: str | None):
    if not raw_token:
        return None
    try:
        token_uuid = uuid.UUID(str(raw_token))
    except ValueError:
        return None
    return (
        PrintOrder.objects.select_related('shop', 'branch')
        .prefetch_related('items', 'files', 'status_history', 'quotes__items')
        .filter(reference=reference, tracking_token=token_uuid)
        .first()
    )


class PublicBranchDetailView(APIView):
    """GET /api/printshops/public/branches/<slug>/ — Public branch & shop configuration."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, slug):
        branch = (
            PrintBranch.objects.select_related('shop')
            .filter(slug=slug, is_active=True, shop__is_active=True)
            .first()
        )
        if branch is None:
            return Response(
                {'detail': _("Agence d'impression introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        shop = branch.shop
        return Response(
            {
                'branch': {
                    'id': str(branch.id),
                    'name': branch.name,
                    'slug': branch.slug,
                    'address': branch.address,
                    'phone': branch.phone,
                    'opening_hours': branch.opening_hours,
                    'available_options': branch.available_options,
                },
                'shop': {
                    'id': str(shop.id),
                    'name': shop.name,
                    'slug': shop.slug,
                    'phone': shop.phone,
                    'email': shop.email,
                    'address': shop.address,
                    'currency': shop.currency,
                    'default_language': shop.default_language,
                },
                'available_options': branch.available_options,
                'accepted_formats': shop.accepted_formats,
                'max_file_size_mb': shop.max_file_size_mb,
            },
            status=status.HTTP_200_OK,
        )


class PublicBranchOrderCreateView(APIView):
    """POST /api/printshops/public/branches/<slug>/orders/ — Submit a public print order."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, slug):
        branch = (
            PrintBranch.objects.select_related('shop')
            .filter(slug=slug, is_active=True, shop__is_active=True)
            .first()
        )
        if branch is None:
            return Response(
                {'detail': _("Agence d'impression introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = PublicOrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        uploaded_files = request.FILES.getlist('files')
        saved_paths = []
        try:
            with transaction.atomic():
                order = PrintOrder.objects.create(
                    shop=branch.shop,
                    branch=branch,
                    customer_name=data['customer_name'],
                    customer_phone=data['customer_phone'],
                    customer_email=data.get('customer_email', ''),
                    instructions=data.get('instructions', ''),
                    status=PrintOrder.STATUS_NEW,
                )

                for item_data in data['items']:
                    PrintOrderItem.objects.create(order=order, **item_data)

                for uploaded in uploaded_files:
                    meta = default_private_storage.validate_and_save(
                        uploaded, branch.shop, order
                    )
                    saved_paths.append(meta['stored_path'])
                    PrintOrderFile.objects.create(order=order, **meta)

                PrintOrderStatusHistory.objects.create(
                    order=order,
                    from_status='',
                    to_status=PrintOrder.STATUS_NEW,
                    note=_("Commande créée par le client"),
                )
        except FileValidationError as exc:
            for path in saved_paths:
                default_private_storage.delete_file(path)
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            for path in saved_paths:
                default_private_storage.delete_file(path)
            raise

        try:
            from api.telegram_bot import notify_new_print_order
            notify_new_print_order(order)
        except Exception:
            pass

        return Response(
            {
                'id': str(order.id),
                'reference': order.reference,
                'tracking_token': str(order.tracking_token),
                'status': order.status,
                'status_display': order.get_status_display(),
                'files_count': len(saved_paths),
                'items_count': len(data['items']),
            },
            status=status.HTTP_201_CREATED,
        )


class PublicOrderTrackingView(APIView):
    """GET /api/printshops/public/orders/<reference>/?token=<tracking_token>"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, reference):
        token = request.query_params.get('token')
        order = _get_public_order_or_404(reference, token)
        if order is None:
            return Response(
                {'detail': _("Commande introuvable ou jeton de suivi invalide.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        latest_quote = (
            order.quotes.filter(
                status__in=[
                    PrintQuote.STATUS_SENT,
                    PrintQuote.STATUS_ACCEPTED,
                    PrintQuote.STATUS_REJECTED,
                ]
            )
            .prefetch_related('items')
            .order_by('-created_at')
            .first()
        )

        return Response(
            {
                'reference': order.reference,
                'status': order.status,
                'status_display': order.get_status_display(),
                'customer_name': order.customer_name,
                'instructions': order.instructions,
                'total_amount': str(order.total_amount),
                'currency': order.shop.currency,
                'branch': {
                    'name': order.branch.name,
                    'slug': order.branch.slug,
                    'phone': order.branch.phone,
                    'address': order.branch.address,
                },
                'shop': {
                    'name': order.shop.name,
                    'phone': order.shop.phone,
                    'currency': order.shop.currency,
                },
                'items': PrintOrderItemSerializer(order.items.all(), many=True).data,
                'files': PrintOrderFileMetadataSerializer(order.files.all(), many=True).data,
                'status_history': PrintOrderStatusHistorySerializer(
                    order.status_history.all(), many=True
                ).data,
                'latest_quote': PrintQuoteSerializer(latest_quote).data if latest_quote else None,
                'created_at': order.created_at,
                'updated_at': order.updated_at,
            },
            status=status.HTTP_200_OK,
        )


class PublicOrderQuoteResponseView(APIView):
    """POST /api/printshops/public/orders/<reference>/quote-response/"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, reference):
        token = request.data.get('token') or request.query_params.get('token')
        action = (request.data.get('action') or '').strip().lower()

        order = _get_public_order_or_404(reference, token)
        if order is None:
            return Response(
                {'detail': _("Commande introuvable ou jeton de suivi invalide.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        if action not in ('accept', 'reject'):
            return Response(
                {'detail': _("Action invalide. Utilisez 'accept' ou 'reject'.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        quote = (
            order.quotes.filter(status=PrintQuote.STATUS_SENT)
            .order_by('-created_at')
            .first()
        )
        if quote is None:
            return Response(
                {'detail': _("Aucun devis en attente de réponse pour cette commande.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            old_status = order.status
            if action == 'accept':
                quote.status = PrintQuote.STATUS_ACCEPTED
                quote.save(update_fields=['status', 'updated_at'])
                order.status = PrintOrder.STATUS_VALIDATED
                order.total_amount = quote.total_amount
                order.save(update_fields=['status', 'total_amount', 'updated_at'])
                note = _("Devis %(ref)s accepté par le client") % {'ref': quote.reference}
            else:
                quote.status = PrintQuote.STATUS_REJECTED
                quote.save(update_fields=['status', 'updated_at'])
                order.status = PrintOrder.STATUS_AWAITING_QUOTE
                order.save(update_fields=['status', 'updated_at'])
                note = _("Devis %(ref)s refusé par le client") % {'ref': quote.reference}

            PrintOrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=order.status,
                note=note,
            )

        try:
            from api.telegram_bot import notify_print_quote_response
            notify_print_quote_response(order, quote, action)
        except Exception:
            pass

        return Response(
            {
                'reference': order.reference,
                'order_status': order.status,
                'order_status_display': order.get_status_display(),
                'quote_reference': quote.reference,
                'quote_status': quote.status,
            },
            status=status.HTTP_200_OK,
        )


class BranchListCreateView(APIView):
    """GET/POST /api/printshops/branches/ — List or create branches for the authenticated shop."""

    authentication_classes = [PrintShopTokenAuthentication]

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsPrintShopOwnerOrManager()]
        return [IsPrintShopMember()]

    def get(self, request):
        qs = PrintBranch.objects.filter(shop=request.printshop)
        if request.GET.get('include_inactive') != '1':
            qs = qs.filter(is_active=True)
        branches = qs.order_by('name')
        return Response(
            PrintBranchManageSerializer(branches, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = PrintBranchManageSerializer(
            data=request.data, context={'shop': request.printshop}
        )
        serializer.is_valid(raise_exception=True)
        branch = serializer.save()
        return Response(
            PrintBranchManageSerializer(branch).data,
            status=status.HTTP_201_CREATED,
        )


class BranchDetailUpdateView(APIView):
    """PATCH/DELETE /api/printshops/branches/<branch_id>/ — Update or delete/archive a branch."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopOwnerOrManager]

    def patch(self, request, branch_id):
        branch = PrintBranch.objects.filter(id=branch_id, shop=request.printshop).first()
        if branch is None:
            return Response(
                {'detail': _("Agence introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = PrintBranchManageSerializer(
            branch, data=request.data, partial=True, context={'shop': request.printshop}
        )
        serializer.is_valid(raise_exception=True)
        branch = serializer.save()
        return Response(
            PrintBranchManageSerializer(branch).data,
            status=status.HTTP_200_OK,
        )

    def delete(self, request, branch_id):
        branch = PrintBranch.objects.filter(id=branch_id, shop=request.printshop).first()
        if branch is None:
            return Response(
                {'detail': _("Agence introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        if branch.orders.exists():
            branch.is_active = False
            branch.save(update_fields=['is_active'])
            return Response(
                {
                    'deleted': False,
                    'archived': True,
                    'detail': _("Agence archivée car elle possède des commandes associées."),
                },
                status=status.HTTP_200_OK,
            )

        branch.delete()
        return Response(
            {
                'deleted': True,
                'archived': False,
                'detail': _("Agence supprimée avec succès."),
            },
            status=status.HTTP_200_OK,
        )


class OrderListView(APIView):
    """GET /api/printshops/orders/ — List orders strictly scoped to request.printshop."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopMember]

    def get(self, request):
        qs = (
            PrintOrder.objects.filter(shop=request.printshop)
            .select_related('branch', 'assigned_to__user')
            .prefetch_related('files', 'items')
            .order_by('-created_at')
        )

        order_status = request.query_params.get('status')
        if order_status:
            qs = qs.filter(status=order_status)

        branch_param = request.query_params.get('branch')
        if branch_param:
            try:
                branch_uuid = uuid.UUID(branch_param)
                qs = qs.filter(branch_id=branch_uuid)
            except ValueError:
                qs = qs.filter(branch__slug=branch_param)

        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(reference__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(customer_phone__icontains=search)
                | Q(customer_email__icontains=search)
            )

        return Response(
            PrintOrderDashboardListSerializer(qs, many=True).data,
            status=status.HTTP_200_OK,
        )


class OrderDetailView(APIView):
    """GET /api/printshops/orders/<order_id>/ — Order detail scoped to request.printshop."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopMember]

    def get(self, request, order_id):
        order = (
            PrintOrder.objects.filter(id=order_id, shop=request.printshop)
            .select_related('branch', 'assigned_to__user')
            .prefetch_related('items', 'files', 'status_history__changed_by', 'quotes__items')
            .first()
        )
        if order is None:
            return Response(
                {'detail': _("Commande introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            PrintOrderDashboardSerializer(order).data,
            status=status.HTTP_200_OK,
        )


class OrderTransitionView(APIView):
    """POST /api/printshops/orders/<order_id>/transition/ — Transition order status."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopMember]

    def post(self, request, order_id):
        order = PrintOrder.objects.filter(id=order_id, shop=request.printshop).first()
        if order is None:
            return Response(
                {'detail': _("Commande introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = OrderTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        assigned_membership = order.assigned_to
        if 'assigned_to' in data:
            assigned_id = data['assigned_to']
            if assigned_id is None:
                assigned_membership = None
            else:
                assigned_membership = PrintShopMembership.objects.filter(
                    id=assigned_id, shop=request.printshop, is_active=True
                ).first()
                if assigned_membership is None:
                    return Response(
                        {'detail': _("Membre d'équipe introuvable dans cette imprimerie.")},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        with transaction.atomic():
            old_status = order.status
            order.status = data['status']
            order.assigned_to = assigned_membership
            order.save(update_fields=['status', 'assigned_to', 'updated_at'])

            PrintOrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=order.status,
                changed_by=request.user,
                note=data.get('note', ''),
            )

        return Response(
            PrintOrderDashboardSerializer(order).data,
            status=status.HTTP_200_OK,
        )


class OrderWhatsAppLinkView(APIView):
    """GET /api/printshops/orders/<order_id>/whatsapp-link/ — Localized WhatsApp share URL."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopMember]

    def get(self, request, order_id):
        order = (
            PrintOrder.objects.select_related('shop', 'branch')
            .filter(id=order_id, shop=request.printshop)
            .first()
        )
        if order is None:
            return Response(
                {'detail': _("Commande introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        tracking_url = request.query_params.get('tracking_url') or request.build_absolute_uri(
            f'/api/printshops/public/orders/{order.reference}/?token={order.tracking_token}'
        )
        status_label = order.get_status_display()
        message = _(
            "Bonjour %(name)s, votre commande %(ref)s chez %(shop)s est actuellement : %(status)s. Suivi : %(url)s"
        ) % {
            'name': order.customer_name,
            'ref': order.reference,
            'shop': order.shop.name,
            'status': status_label,
            'url': tracking_url,
        }

        digits = re.sub(r'\D+', '', order.customer_phone or '')
        encoded_msg = urlquote(message)
        if digits:
            whatsapp_url = f'https://wa.me/{digits}?text={encoded_msg}'
        else:
            whatsapp_url = f'https://wa.me/?text={encoded_msg}'

        return Response(
            {
                'whatsapp_url': whatsapp_url,
                'message': message,
                'tracking_url': tracking_url,
            },
            status=status.HTTP_200_OK,
        )


class FileDownloadUrlView(APIView):
    """GET /api/printshops/files/<file_id>/download-url/ — Issue short-lived signed download URL."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopMember]

    def get(self, request, file_id):
        file_obj = (
            PrintOrderFile.objects.select_related('order')
            .filter(id=file_id, order__shop=request.printshop)
            .first()
        )
        if file_obj is None:
            return Response(
                {'detail': _("Fichier introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        token = generate_download_token(file_obj.id)
        download_url = f'/api/printshops/files/{file_obj.id}/download/?token={token}'
        return Response(
            {
                'download_url': download_url,
                'expires_in': DEFAULT_DOWNLOAD_TOKEN_MAX_AGE,
            },
            status=status.HTTP_200_OK,
        )


class FileDownloadView(APIView):
    """GET /api/printshops/files/<file_id>/download/?token=... — Stream private file."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, file_id):
        token = request.query_params.get('token', '')
        try:
            verify_download_token(token, file_id)
        except DownloadTokenError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )

        file_obj = PrintOrderFile.objects.filter(id=file_id).first()
        if file_obj is None:
            return Response(
                {'detail': _("Fichier introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            handle = default_private_storage.open_file(file_obj.stored_path)
        except FileNotFoundError:
            return Response(
                {'detail': _("Fichier introuvable sur le serveur.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        return FileResponse(
            handle,
            as_attachment=True,
            filename=file_obj.original_name,
            content_type=file_obj.mime_type or 'application/octet-stream',
        )


class OrderQuoteCreateView(APIView):
    """POST /api/printshops/orders/<order_id>/quotes/ — Create and send a PrintQuote."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopOwnerOrManager]

    def post(self, request, order_id):
        order = PrintOrder.objects.filter(id=order_id, shop=request.printshop).first()
        if order is None:
            return Response(
                {'detail': _("Commande introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = PrintQuoteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        discount_amount = data.get('discount_amount', Decimal('0.00'))
        extra_fees = data.get('extra_fees', Decimal('0.00'))

        with transaction.atomic():
            subtotal = Decimal('0.00')
            quote = PrintQuote.objects.create(
                order=order,
                status=PrintQuote.STATUS_SENT,
                valid_until=data.get('valid_until'),
                discount_amount=discount_amount,
                extra_fees=extra_fees,
                notes=data.get('notes', ''),
            )

            for item in data['items']:
                line_total = Decimal(item['quantity']) * Decimal(item['unit_price'])
                subtotal += line_total
                PrintQuoteItem.objects.create(
                    quote=quote,
                    designation=item['designation'],
                    quantity=item['quantity'],
                    unit_price=item['unit_price'],
                    line_total=line_total,
                )

            total_amount = max(Decimal('0.00'), subtotal + extra_fees - discount_amount)
            quote.total_amount = total_amount
            quote.save(update_fields=['total_amount', 'updated_at'])

            old_status = order.status
            order.status = PrintOrder.STATUS_QUOTE_SENT
            order.total_amount = total_amount
            order.save(update_fields=['status', 'total_amount', 'updated_at'])

            PrintOrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=PrintOrder.STATUS_QUOTE_SENT,
                changed_by=request.user,
                note=_("Devis %(ref)s envoyé au client") % {'ref': quote.reference},
            )

        return Response(
            PrintQuoteSerializer(quote).data,
            status=status.HTTP_201_CREATED,
        )


class QuoteConvertToInvoiceView(APIView):
    """POST /api/printshops/quotes/<quote_id>/convert-to-invoice/ — Convert quote to BillingDocument."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopOwnerOrManager]

    def post(self, request, quote_id):
        quote = (
            PrintQuote.objects.select_related('order__shop', 'order__branch', 'billing_document')
            .prefetch_related('items')
            .filter(id=quote_id, order__shop=request.printshop)
            .first()
        )
        if quote is None:
            return Response(
                {'detail': _("Devis introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        if quote.billing_document is not None:
            return Response(
                {'detail': _("Ce devis a déjà été converti en facture.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order = quote.order
        with transaction.atomic():
            client = None
            if order.customer_phone:
                client = Client.objects.filter(whatsapp=order.customer_phone).first()
            if client is None and order.customer_email:
                client = Client.objects.filter(email=order.customer_email).first()
            if client is None:
                client = Client.objects.create(
                    name=order.customer_name,
                    whatsapp=order.customer_phone or None,
                    email=order.customer_email or None,
                    address=order.branch.address or None,
                )

            billing_doc = BillingDocument.objects.create(
                doc_type=BillingDocument.TYPE_FACTURE,
                client=client,
                billing_client_name=order.customer_name,
                billing_whatsapp=order.customer_phone or '',
                billing_email=order.customer_email or '',
                discount=int(quote.discount_amount),
                currency=order.shop.currency or 'XOF',
                notes=quote.notes or _("Facture générée depuis la commande %(ref)s") % {'ref': order.reference},
            )

            for item in quote.items.all():
                BillingLine.objects.create(
                    document=billing_doc,
                    designation=item.designation,
                    quantity=item.quantity,
                    unit_price=int(item.unit_price),
                )

            if quote.extra_fees and quote.extra_fees > 0:
                BillingLine.objects.create(
                    document=billing_doc,
                    designation=_("Frais supplémentaires"),
                    quantity=1,
                    unit_price=int(quote.extra_fees),
                )

            billing_doc.refresh_from_db()
            quote.billing_document = billing_doc
            quote.save(update_fields=['billing_document', 'updated_at'])

        return Response(
            {
                'billing_document_id': billing_doc.id,
                'document_number': billing_doc.document_number,
                'total': billing_doc.total,
                'currency': billing_doc.currency,
            },
            status=status.HTTP_201_CREATED,
        )


class TeamListManageView(APIView):
    """GET/POST /api/printshops/team/ — Owner-only team management."""

    authentication_classes = [PrintShopTokenAuthentication]
    permission_classes = [IsPrintShopOwner]

    def get(self, request):
        memberships = (
            PrintShopMembership.objects.filter(shop=request.printshop)
            .select_related('user', 'branch')
            .order_by('role', 'user__username')
        )
        return Response(
            PrintShopMembershipSerializer(memberships, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        membership_id = request.data.get('membership_id')
        if membership_id:
            target = PrintShopMembership.objects.filter(
                id=membership_id, shop=request.printshop
            ).first()
            if target is None:
                return Response(
                    {'detail': _("Membre introuvable.")},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if 'is_active' in request.data:
                target.is_active = bool(request.data['is_active'])
            else:
                target.is_active = not target.is_active
            if 'role' in request.data:
                role = request.data['role']
                valid_roles = {c[0] for c in PrintShopMembership.ROLE_CHOICES}
                if role not in valid_roles:
                    return Response(
                        {'detail': _("Rôle invalide.")},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                target.role = role
            target.save()
            return Response(
                PrintShopMembershipSerializer(target).data,
                status=status.HTTP_200_OK,
            )

        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        email = (request.data.get('email') or '').strip()
        role = request.data.get('role') or PrintShopMembership.ROLE_OPERATOR
        branch_id = request.data.get('branch_id')

        valid_roles = {c[0] for c in PrintShopMembership.ROLE_CHOICES}
        if role not in valid_roles:
            return Response(
                {'detail': _("Rôle invalide.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not username:
            return Response(
                {'detail': _("Le nom d'utilisateur est requis.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        branch = None
        if branch_id:
            branch = PrintBranch.objects.filter(id=branch_id, shop=request.printshop).first()
            if branch is None:
                return Response(
                    {'detail': _("Agence introuvable dans cette imprimerie.")},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        User = get_user_model()
        user = User.objects.filter(username=username).first()
        if user is None:
            if not password:
                return Response(
                    {'detail': _("Un mot de passe est requis pour créer un nouvel utilisateur.")},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user = User.objects.create_user(username=username, email=email, password=password)

        if PrintShopMembership.objects.filter(user=user, shop=request.printshop).exists():
            return Response(
                {'detail': _("Cet utilisateur est déjà membre de cette imprimerie.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        membership = PrintShopMembership.objects.create(
            user=user,
            shop=request.printshop,
            branch=branch,
            role=role,
            is_active=True,
        )
        return Response(
            PrintShopMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request):
        membership_id = request.GET.get('membership_id') or request.data.get('membership_id')
        if not membership_id:
            return Response(
                {'detail': _("Identifiant de membre requis.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target = PrintShopMembership.objects.filter(
            id=membership_id, shop=request.printshop
        ).first()
        if target is None:
            return Response(
                {'detail': _("Membre introuvable.")},
                status=status.HTTP_404_NOT_FOUND,
            )
        if target.user_id == request.user.id:
            return Response(
                {'detail': _("Vous ne pouvez pas supprimer votre propre accès.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target.delete()
        return Response(
            {'deleted': True, 'detail': _("Membre supprimé de l'équipe.")},
            status=status.HTTP_200_OK,
        )
