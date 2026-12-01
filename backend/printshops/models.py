import secrets
import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _l


def default_accepted_formats():
    """Return the default list of accepted upload file extensions."""
    return ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx', 'pptx']


def _generate_unique_reference(model_cls, prefix):
    """Generate a unique reference of the form `<prefix>-<YYYY>-<6-char-hex>`."""
    year = timezone.now().year
    for _ in range(20):
        suffix = secrets.token_hex(3).upper()
        candidate = f'{prefix}-{year}-{suffix}'
        if not model_cls.objects.filter(reference=candidate).exists():
            return candidate
    return f'{prefix}-{year}-{uuid.uuid4().hex[:6].upper()}'


class PrintShop(models.Model):
    """Imprimerie partenaire utilisant GraphistePrint."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, verbose_name=_l("Nom"))
    slug = models.SlugField(max_length=120, unique=True, verbose_name=_l("Slug"))
    email = models.EmailField(blank=True, verbose_name=_l("Email"))
    phone = models.CharField(max_length=50, blank=True, verbose_name=_l("Téléphone"))
    address = models.TextField(blank=True, verbose_name=_l("Adresse"))
    currency = models.CharField(max_length=10, default='XOF', verbose_name=_l("Devise"))
    default_language = models.CharField(
        max_length=10, default='fr', verbose_name=_l("Langue par défaut")
    )
    accepted_formats = models.JSONField(
        default=default_accepted_formats, verbose_name=_l("Formats acceptés")
    )
    max_file_size_mb = models.PositiveIntegerField(
        default=25, verbose_name=_l("Taille max fichier (Mo)")
    )
    is_active = models.BooleanField(default=True, verbose_name=_l("Actif"))
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))

    class Meta:
        verbose_name = _l("Imprimerie")
        verbose_name_plural = _l("Imprimeries")
        ordering = ['name']

    def __str__(self):
        return self.name


class PrintBranch(models.Model):
    """Agence / point de vente rattaché à une imprimerie."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    shop = models.ForeignKey(
        PrintShop,
        on_delete=models.CASCADE,
        related_name='branches',
        verbose_name=_l("Imprimerie"),
    )
    name = models.CharField(max_length=200, verbose_name=_l("Nom de l'agence"))
    slug = models.SlugField(max_length=120, unique=True, verbose_name=_l("Slug public"))
    address = models.TextField(blank=True, verbose_name=_l("Adresse"))
    phone = models.CharField(max_length=50, blank=True, verbose_name=_l("Téléphone"))
    opening_hours = models.CharField(
        max_length=255, blank=True, verbose_name=_l("Horaires d'ouverture")
    )
    available_options = models.JSONField(
        default=dict, blank=True, verbose_name=_l("Options disponibles")
    )
    is_active = models.BooleanField(default=True, verbose_name=_l("Actif"))
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))

    class Meta:
        verbose_name = _l("Agence d'impression")
        verbose_name_plural = _l("Agences d'impression")
        ordering = ['shop__name', 'name']

    def __str__(self):
        return f'{self.shop.name} — {self.name}'


class PrintShopMembership(models.Model):
    """Rattachement d'un utilisateur staff à une imprimerie et éventuellement une agence."""

    ROLE_OWNER = 'owner'
    ROLE_MANAGER = 'manager'
    ROLE_OPERATOR = 'operator'
    ROLE_CHOICES = [
        (ROLE_OWNER, _l("Propriétaire")),
        (ROLE_MANAGER, _l("Responsable")),
        (ROLE_OPERATOR, _l("Opérateur")),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='printshop_memberships',
        verbose_name=_l("Utilisateur"),
    )
    shop = models.ForeignKey(
        PrintShop,
        on_delete=models.CASCADE,
        related_name='memberships',
        verbose_name=_l("Imprimerie"),
    )
    branch = models.ForeignKey(
        PrintBranch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='memberships',
        verbose_name=_l("Agence"),
    )
    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default=ROLE_OPERATOR,
        verbose_name=_l("Rôle"),
    )
    is_active = models.BooleanField(default=True, verbose_name=_l("Actif"))
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))

    class Meta:
        verbose_name = _l("Membre d'imprimerie")
        verbose_name_plural = _l("Membres d'imprimerie")
        unique_together = [('user', 'shop')]
        ordering = ['shop__name', 'role']

    def __str__(self):
        return f'{self.user} ({self.get_role_display()} — {self.shop.name})'


class PrintOrder(models.Model):
    """Commande d'impression soumise via une agence."""

    STATUS_NEW = 'new'
    STATUS_TO_VERIFY = 'to_verify'
    STATUS_AWAITING_QUOTE = 'awaiting_quote'
    STATUS_QUOTE_SENT = 'quote_sent'
    STATUS_AWAITING_VALIDATION = 'awaiting_validation'
    STATUS_AWAITING_PAYMENT = 'awaiting_payment'
    STATUS_VALIDATED = 'validated'
    STATUS_IN_PRODUCTION = 'in_production'
    STATUS_QUALITY_CHECK = 'quality_check'
    STATUS_COMPLETED = 'completed'
    STATUS_READY_FOR_PICKUP = 'ready_for_pickup'
    STATUS_DELIVERED = 'delivered'
    STATUS_CANCELLED = 'cancelled'

    STATUS_CHOICES = [
        (STATUS_NEW, _l("Nouveau")),
        (STATUS_TO_VERIFY, _l("À vérifier")),
        (STATUS_AWAITING_QUOTE, _l("En attente de devis")),
        (STATUS_QUOTE_SENT, _l("Devis envoyé")),
        (STATUS_AWAITING_VALIDATION, _l("En attente de validation")),
        (STATUS_AWAITING_PAYMENT, _l("En attente de paiement")),
        (STATUS_VALIDATED, _l("Validé")),
        (STATUS_IN_PRODUCTION, _l("En production")),
        (STATUS_QUALITY_CHECK, _l("Contrôle qualité")),
        (STATUS_COMPLETED, _l("Terminé")),
        (STATUS_READY_FOR_PICKUP, _l("Prêt pour retrait")),
        (STATUS_DELIVERED, _l("Livré")),
        (STATUS_CANCELLED, _l("Annulé")),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(
        max_length=32, unique=True, editable=False, verbose_name=_l("Référence")
    )
    shop = models.ForeignKey(
        PrintShop,
        on_delete=models.CASCADE,
        related_name='orders',
        verbose_name=_l("Imprimerie"),
    )
    branch = models.ForeignKey(
        PrintBranch,
        on_delete=models.CASCADE,
        related_name='orders',
        verbose_name=_l("Agence"),
    )
    tracking_token = models.UUIDField(
        default=uuid.uuid4, unique=True, editable=False, verbose_name=_l("Jeton de suivi")
    )
    customer_name = models.CharField(max_length=200, verbose_name=_l("Nom du client"))
    customer_phone = models.CharField(
        max_length=50, verbose_name=_l("Téléphone du client")
    )
    customer_email = models.EmailField(blank=True, verbose_name=_l("Email du client"))
    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default=STATUS_NEW,
        verbose_name=_l("Statut"),
    )
    instructions = models.TextField(blank=True, verbose_name=_l("Instructions"))
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Montant total"),
    )
    assigned_to = models.ForeignKey(
        PrintShopMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_orders',
        verbose_name=_l("Assigné à"),
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))
    updated_at = models.DateTimeField(auto_now=True, verbose_name=_l("Mis à jour le"))

    class Meta:
        verbose_name = _l("Commande d'impression")
        verbose_name_plural = _l("Commandes d'impression")
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = _generate_unique_reference(PrintOrder, 'GP')
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.reference} — {self.customer_name}'


class PrintOrderItem(models.Model):
    """Ligne de spécification technique d'une commande d'impression."""

    COLOR_BW = 'bw'
    COLOR_COLOR = 'color'
    COLOR_MODE_CHOICES = [
        (COLOR_BW, _l("Noir & Blanc")),
        (COLOR_COLOR, _l("Couleur")),
    ]

    SIDES_SINGLE = 'single'
    SIDES_DOUBLE = 'double'
    SIDES_CHOICES = [
        (SIDES_SINGLE, _l("Recto")),
        (SIDES_DOUBLE, _l("Recto-Verso")),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        PrintOrder,
        on_delete=models.CASCADE,
        related_name='items',
        verbose_name=_l("Commande"),
    )
    document_type = models.CharField(max_length=100, verbose_name=_l("Type de document"))
    format_name = models.CharField(max_length=100, verbose_name=_l("Format"))
    color_mode = models.CharField(
        max_length=20,
        choices=COLOR_MODE_CHOICES,
        default=COLOR_BW,
        verbose_name=_l("Mode couleur"),
    )
    sides = models.CharField(
        max_length=20,
        choices=SIDES_CHOICES,
        default=SIDES_SINGLE,
        verbose_name=_l("Impression"),
    )
    paper_type = models.CharField(
        max_length=100, blank=True, verbose_name=_l("Type de papier")
    )
    finishing_options = models.JSONField(
        default=list, blank=True, verbose_name=_l("Finitions")
    )
    quantity = models.PositiveIntegerField(default=1, verbose_name=_l("Quantité"))
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Prix unitaire"),
    )
    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Total ligne"),
    )

    class Meta:
        verbose_name = _l("Ligne de commande")
        verbose_name_plural = _l("Lignes de commande")

    def __str__(self):
        return f'{self.order.reference} — {self.document_type} ({self.format_name} x{self.quantity})'


class PrintOrderFile(models.Model):
    """Fichier joint à une commande d'impression."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        PrintOrder,
        on_delete=models.CASCADE,
        related_name='files',
        verbose_name=_l("Commande"),
    )
    original_name = models.CharField(max_length=255, verbose_name=_l("Nom d'origine"))
    stored_path = models.CharField(max_length=500, verbose_name=_l("Chemin de stockage"))
    mime_type = models.CharField(max_length=120, blank=True, verbose_name=_l("Type MIME"))
    size_bytes = models.BigIntegerField(default=0, verbose_name=_l("Taille (octets)"))
    sha256 = models.CharField(max_length=64, blank=True, verbose_name=_l("Empreinte SHA-256"))
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Téléversé le"))

    class Meta:
        verbose_name = _l("Fichier de commande")
        verbose_name_plural = _l("Fichiers de commande")
        ordering = ['uploaded_at']

    def __str__(self):
        return f'{self.order.reference} — {self.original_name}'


class PrintOrderStatusHistory(models.Model):
    """Historique des transitions de statut d'une commande d'impression."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        PrintOrder,
        on_delete=models.CASCADE,
        related_name='status_history',
        verbose_name=_l("Commande"),
    )
    from_status = models.CharField(
        max_length=30,
        choices=PrintOrder.STATUS_CHOICES,
        blank=True,
        verbose_name=_l("Ancien statut"),
    )
    to_status = models.CharField(
        max_length=30,
        choices=PrintOrder.STATUS_CHOICES,
        verbose_name=_l("Nouveau statut"),
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='printorder_status_changes',
        verbose_name=_l("Modifié par"),
    )
    note = models.TextField(blank=True, verbose_name=_l("Note"))
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))

    class Meta:
        verbose_name = _l("Historique de statut")
        verbose_name_plural = _l("Historiques de statut")
        ordering = ['created_at']

    def __str__(self):
        return f'{self.order.reference}: {self.from_status or "—"} -> {self.to_status}'


class PrintQuote(models.Model):
    """Devis associé à une commande d'impression."""

    STATUS_DRAFT = 'draft'
    STATUS_SENT = 'sent'
    STATUS_ACCEPTED = 'accepted'
    STATUS_REJECTED = 'rejected'
    STATUS_CHOICES = [
        (STATUS_DRAFT, _l("Brouillon")),
        (STATUS_SENT, _l("Envoyé")),
        (STATUS_ACCEPTED, _l("Accepté")),
        (STATUS_REJECTED, _l("Refusé")),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        PrintOrder,
        on_delete=models.CASCADE,
        related_name='quotes',
        verbose_name=_l("Commande"),
    )
    reference = models.CharField(
        max_length=32, unique=True, editable=False, verbose_name=_l("Référence")
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_DRAFT,
        verbose_name=_l("Statut"),
    )
    valid_until = models.DateField(null=True, blank=True, verbose_name=_l("Valide jusqu'au"))
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Remise"),
    )
    extra_fees = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Frais supplémentaires"),
    )
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Montant total"),
    )
    notes = models.TextField(blank=True, verbose_name=_l("Notes"))
    billing_document = models.ForeignKey(
        'api.BillingDocument',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='print_quotes',
        verbose_name=_l("Document de facturation"),
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_l("Créé le"))
    updated_at = models.DateTimeField(auto_now=True, verbose_name=_l("Mis à jour le"))

    class Meta:
        verbose_name = _l("Devis d'impression")
        verbose_name_plural = _l("Devis d'impression")
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = _generate_unique_reference(PrintQuote, 'DEV-GP')
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.reference} ({self.order.reference})'


class PrintQuoteItem(models.Model):
    """Ligne de détail d'un devis d'impression."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    quote = models.ForeignKey(
        PrintQuote,
        on_delete=models.CASCADE,
        related_name='items',
        verbose_name=_l("Devis"),
    )
    designation = models.CharField(max_length=255, verbose_name=_l("Désignation"))
    quantity = models.PositiveIntegerField(default=1, verbose_name=_l("Quantité"))
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Prix unitaire"),
    )
    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name=_l("Total ligne"),
    )

    class Meta:
        verbose_name = _l("Ligne de devis")
        verbose_name_plural = _l("Lignes de devis")

    def __str__(self):
        return f'{self.quote.reference} — {self.designation}'
