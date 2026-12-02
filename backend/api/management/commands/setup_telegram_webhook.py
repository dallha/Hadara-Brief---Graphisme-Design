import os

import requests
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Register the Telegram Bot webhook and slash commands menu.'

    def add_arguments(self, parser):
        parser.add_argument(
            'base_url',
            nargs='?',
            default=os.getenv('BACKEND_URL', 'https://hadara-backend.onrender.com'),
            help='Public HTTPS base URL of the Django backend.',
        )

    def handle(self, *args, **options):
        token = os.getenv('TELEGRAM_BOT_TOKEN', '').strip()
        if not token:
            raise CommandError('TELEGRAM_BOT_TOKEN is not set.')

        base_url = options['base_url'].rstrip('/')
        webhook_url = f'{base_url}/api/telegram/webhook/'
        secret = os.getenv('TELEGRAM_WEBHOOK_SECRET', '').strip()

        payload = {'url': webhook_url}
        if secret:
            payload['secret_token'] = secret

        resp = requests.post(
            f'https://api.telegram.org/bot{token}/setWebhook',
            json=payload,
            timeout=10,
        )
        self.stdout.write(f'setWebhook ({webhook_url}): {resp.status_code} {resp.text}')

        commands = [
            {'command': 'start', 'description': 'Menu principal Hadara & GraphistePrint'},
            {'command': 'briefs', 'description': 'Lister les briefs à traiter'},
            {'command': 'brief', 'description': 'Détail d’un brief (/brief HAD-0001)'},
            {'command': 'print', 'description': 'Commandes GraphistePrint à traiter'},
            {'command': 'order', 'description': 'Détail commande Print (/order GP-...)'},
            {'command': 'stats', 'description': 'Statistiques Studio & GraphistePrint'},
        ]
        cmd_resp = requests.post(
            f'https://api.telegram.org/bot{token}/setMyCommands',
            json={'commands': commands},
            timeout=10,
        )
        self.stdout.write(f'setMyCommands: {cmd_resp.status_code} {cmd_resp.text}')
