import os
import secrets

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from printshops.models import PrintBranch, PrintShop, PrintShopMembership

DEFAULT_AVAILABLE_OPTIONS = {
    'formats': ['A4', 'A3', 'A5', '85x55mm', '10x15cm', 'Personnalisé'],
    'doc_types': [
        'Flyer',
        'Carte de visite',
        'Affiche',
        'Brochure / Catalogue',
        'Rapport / Mémoire',
        'Autocollant / Étiquette',
        'Autre',
    ],
    'color_modes': ['bw', 'color'],
    'sides': ['single', 'double'],
    'paper_types': [
        '80g standard',
        '135g couché brillant',
        '170g couché mat',
        '300g cartonné',
        '350g pelliculé',
    ],
    'finishings': [
        'Pelliculage mat',
        'Pelliculage brillant',
        'Reliure spirale',
        'Agrafage livret',
        'Pliage',
        'Découpe massicot',
    ],
}


class Command(BaseCommand):
    help = 'Seed initial GraphistePrint demo shop, branches, and staff users idempotently.'

    @transaction.atomic
    def handle(self, *args, **options):
        shop, shop_created = PrintShop.objects.update_or_create(
            slug='hadara-print',
            defaults={
                'name': 'Hadara Print',
                'email': 'print@hadara-design.com',
                'phone': '+221 33 800 00 00',
                'address': 'Dakar, Sénégal',
                'currency': 'XOF',
                'default_language': 'fr',
                'accepted_formats': ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx', 'pptx'],
                'max_file_size_mb': 25,
                'is_active': True,
            },
        )
        self.stdout.write(
            f"PrintShop '{shop.slug}': {'created' if shop_created else 'updated'}"
        )

        branches_spec = [
            {
                'slug': 'dakar-plateau',
                'name': 'Hadara Print — Dakar Plateau',
                'address': 'Avenue Léopold Sédar Senghor, Dakar Plateau',
                'phone': '+221 33 821 00 01',
                'opening_hours': 'Lun–Sam 08:30–19:00',
            },
            {
                'slug': 'almadies',
                'name': 'Hadara Print — Almadies',
                'address': 'Route des Almadies, Ngor, Dakar',
                'phone': '+221 33 820 00 02',
                'opening_hours': 'Lun–Sam 09:00–19:30',
            },
        ]

        branches = {}
        for spec in branches_spec:
            branch, branch_created = PrintBranch.objects.update_or_create(
                slug=spec['slug'],
                defaults={
                    'shop': shop,
                    'name': spec['name'],
                    'address': spec['address'],
                    'phone': spec['phone'],
                    'opening_hours': spec['opening_hours'],
                    'available_options': DEFAULT_AVAILABLE_OPTIONS,
                    'is_active': True,
                },
            )
            branches[spec['slug']] = branch
            self.stdout.write(
                f"PrintBranch '{branch.slug}': {'created' if branch_created else 'updated'}"
            )

        User = get_user_model()
        users_spec = [
            {
                'username': 'gp_owner',
                'email': 'gp_owner@hadara-print.local',
                'role': PrintShopMembership.ROLE_OWNER,
                'branch': None,
                'is_staff': True,
            },
            {
                'username': 'gp_manager',
                'email': 'gp_manager@hadara-print.local',
                'role': PrintShopMembership.ROLE_MANAGER,
                'branch': branches['dakar-plateau'],
                'is_staff': True,
            },
            {
                'username': 'gp_operator',
                'email': 'gp_operator@hadara-print.local',
                'role': PrintShopMembership.ROLE_OPERATOR,
                'branch': branches['almadies'],
                'is_staff': False,
            },
        ]

        demo_password = os.environ.get('GRAPHISTEPRINT_DEMO_PASSWORD') or secrets.token_urlsafe(16)

        for spec in users_spec:
            user, user_created = User.objects.get_or_create(
                username=spec['username'],
                defaults={
                    'email': spec['email'],
                    'is_staff': spec['is_staff'],
                    'is_active': True,
                },
            )
            user.email = spec['email']
            user.is_staff = spec['is_staff']
            user.is_active = True
            user.set_password(demo_password)
            user.save()

            membership, mem_created = PrintShopMembership.objects.update_or_create(
                user=user,
                shop=shop,
                defaults={
                    'branch': spec['branch'],
                    'role': spec['role'],
                    'is_active': True,
                },
            )
            self.stdout.write(
                f"User '{user.username}' ({'created' if user_created else 'updated'}) -> "
                f"Membership {membership.role} ({'created' if mem_created else 'updated'})"
            )

        self.stdout.write(self.style.SUCCESS('GraphistePrint demo seed completed.'))
