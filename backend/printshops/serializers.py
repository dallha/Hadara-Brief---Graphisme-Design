import json
from decimal import Decimal

from django.utils.text import slugify
from django.utils.translation import gettext as _
from rest_framework import serializers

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


class PrintBranchManageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PrintBranch
        fields = [
            'id',
            'name',
            'slug',
            'address',
            'phone',
            'opening_hours',
            'available_options',
            'is_active',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']
        extra_kwargs = {
            'slug': {'required': False, 'allow_blank': True},
        }

    def validate_slug(self, value):
        value = slugify(value or '')
        if not value:
            return ''
        qs = PrintBranch.objects.filter(slug=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(_("Ce slug d'agence est déjà utilisé."))
        return value

    def create(self, validated_data):
        shop = self.context['shop']
        slug = validated_data.get('slug')
        if not slug:
            base_slug = slugify(f"{shop.slug}-{validated_data['name']}") or 'agence'
            slug = base_slug
            counter = 1
            while PrintBranch.objects.filter(slug=slug).exists():
                counter += 1
                slug = f'{base_slug}-{counter}'
            validated_data['slug'] = slug
        validated_data['shop'] = shop
        return super().create(validated_data)


class PrintOrderItemSerializer(serializers.ModelSerializer):
    finishing_options = serializers.ListField(
        child=serializers.CharField(max_length=100),
        required=False,
        default=list,
    )

    class Meta:
        model = PrintOrderItem
        fields = [
            'id',
            'document_type',
            'format_name',
            'color_mode',
            'sides',
            'paper_type',
            'finishing_options',
            'quantity',
            'unit_price',
            'line_total',
        ]
        read_only_fields = ['id', 'unit_price', 'line_total']

    def validate_quantity(self, value):
        if value < 1:
            raise serializers.ValidationError(_("La quantité doit être au moins 1."))
        return value


class PrintOrderFileMetadataSerializer(serializers.ModelSerializer):
    """Public/staff file metadata without exposing internal stored_path."""

    class Meta:
        model = PrintOrderFile
        fields = [
            'id',
            'original_name',
            'mime_type',
            'size_bytes',
            'sha256',
            'uploaded_at',
        ]


class PrintOrderStatusHistorySerializer(serializers.ModelSerializer):
    to_status_display = serializers.CharField(source='get_to_status_display', read_only=True)
    from_status_display = serializers.CharField(source='get_from_status_display', read_only=True)
    changed_by_username = serializers.CharField(
        source='changed_by.username', read_only=True, default=None
    )

    class Meta:
        model = PrintOrderStatusHistory
        fields = [
            'id',
            'from_status',
            'from_status_display',
            'to_status',
            'to_status_display',
            'note',
            'changed_by_username',
            'created_at',
        ]


class PrintQuoteItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PrintQuoteItem
        fields = ['id', 'designation', 'quantity', 'unit_price', 'line_total']
        read_only_fields = ['id', 'line_total']


class PrintQuoteSerializer(serializers.ModelSerializer):
    items = PrintQuoteItemSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    billing_document_id = serializers.IntegerField(
        source='billing_document.id', read_only=True, default=None
    )
    billing_document_number = serializers.CharField(
        source='billing_document.document_number', read_only=True, default=None
    )

    class Meta:
        model = PrintQuote
        fields = [
            'id',
            'reference',
            'status',
            'status_display',
            'valid_until',
            'discount_amount',
            'extra_fees',
            'total_amount',
            'notes',
            'billing_document_id',
            'billing_document_number',
            'items',
            'created_at',
            'updated_at',
        ]


class PublicOrderCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(max_length=200)
    customer_phone = serializers.CharField(max_length=50)
    customer_email = serializers.EmailField(required=False, allow_blank=True, default='')
    instructions = serializers.CharField(required=False, allow_blank=True, default='')
    items = serializers.JSONField()

    def validate_items(self, value):
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except json.JSONDecodeError as exc:
                raise serializers.ValidationError(_("Le format JSON des articles est invalide.")) from exc

        if not isinstance(value, list) or len(value) == 0:
            raise serializers.ValidationError(_("Au moins un article d'impression est requis."))

        item_serializer = PrintOrderItemSerializer(data=value, many=True)
        item_serializer.is_valid(raise_exception=True)
        return item_serializer.validated_data


class PrintOrderDashboardSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_slug = serializers.CharField(source='branch.slug', read_only=True)
    assigned_to_id = serializers.UUIDField(source='assigned_to.id', read_only=True, default=None)
    assigned_to_username = serializers.CharField(
        source='assigned_to.user.username', read_only=True, default=None
    )
    items = PrintOrderItemSerializer(many=True, read_only=True)
    files = PrintOrderFileMetadataSerializer(many=True, read_only=True)
    status_history = PrintOrderStatusHistorySerializer(many=True, read_only=True)
    quotes = PrintQuoteSerializer(many=True, read_only=True)

    class Meta:
        model = PrintOrder
        fields = [
            'id',
            'reference',
            'tracking_token',
            'status',
            'status_display',
            'customer_name',
            'customer_phone',
            'customer_email',
            'instructions',
            'total_amount',
            'branch_id',
            'branch_name',
            'branch_slug',
            'assigned_to_id',
            'assigned_to_username',
            'items',
            'files',
            'status_history',
            'quotes',
            'created_at',
            'updated_at',
        ]


class PrintOrderDashboardListSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_slug = serializers.CharField(source='branch.slug', read_only=True)
    assigned_to_username = serializers.CharField(
        source='assigned_to.user.username', read_only=True, default=None
    )
    files_count = serializers.IntegerField(source='files.count', read_only=True)
    items_count = serializers.IntegerField(source='items.count', read_only=True)

    class Meta:
        model = PrintOrder
        fields = [
            'id',
            'reference',
            'tracking_token',
            'status',
            'status_display',
            'customer_name',
            'customer_phone',
            'customer_email',
            'total_amount',
            'branch_id',
            'branch_name',
            'branch_slug',
            'assigned_to_username',
            'files_count',
            'items_count',
            'created_at',
            'updated_at',
        ]


class OrderTransitionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=PrintOrder.STATUS_CHOICES)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    assigned_to = serializers.UUIDField(required=False, allow_null=True)


class QuoteLineInputSerializer(serializers.Serializer):
    designation = serializers.CharField(max_length=255)
    quantity = serializers.IntegerField(min_value=1)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.00'))


class PrintQuoteCreateSerializer(serializers.Serializer):
    items = QuoteLineInputSerializer(many=True)
    discount_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal('0.00'), required=False, default=Decimal('0.00')
    )
    extra_fees = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal('0.00'), required=False, default=Decimal('0.00')
    )
    valid_until = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError(_("Le devis doit contenir au moins une ligne."))
        return value


class PrintShopMembershipSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.CharField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = PrintShopMembership
        fields = [
            'id',
            'user_id',
            'username',
            'email',
            'first_name',
            'last_name',
            'role',
            'role_display',
            'branch_id',
            'branch_name',
            'is_active',
            'created_at',
        ]
