import os
from unittest.mock import patch

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from api.models import Brief
from printshops.models import PrintBranch, PrintOrder, PrintShop


class TelegramBotWebhookTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.brief = Brief.objects.create(
            id='HAD-TG-01',
            status='nouveau',
            client_name='Amina Diop',
            whatsapp='+221771112233',
            project_type='affiche',
            main_title='Affiche Tabaski',
        )
        self.shop = PrintShop.objects.create(name='Print TG', slug='print-tg')
        self.branch = PrintBranch.objects.create(shop=self.shop, name='Plateau', slug='plateau-tg')
        self.order = PrintOrder.objects.create(
            shop=self.shop,
            branch=self.branch,
            customer_name='Moussa Sall',
            customer_phone='+221774445566',
            status=PrintOrder.STATUS_NEW,
        )

    @patch.dict(os.environ, {'TELEGRAM_BOT_TOKEN': 'fake-token', 'TELEGRAM_CHAT_ID': '123456', 'TELEGRAM_WEBHOOK_SECRET': 'sec-99'})
    def test_webhook_rejects_invalid_secret_and_chat(self):
        r1 = self.client.post('/api/telegram/webhook/', {'message': {'chat': {'id': 123456}, 'text': '/start'}}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_403_FORBIDDEN)

        r2 = self.client.post(
            '/api/telegram/webhook/',
            {'message': {'chat': {'id': 999999}, 'text': '/start'}},
            format='json',
            HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN='sec-99',
        )
        self.assertEqual(r2.status_code, status.HTTP_403_FORBIDDEN)

    @patch('api.telegram_bot._telegram_api')
    @patch.dict(os.environ, {'TELEGRAM_BOT_TOKEN': 'fake-token', 'TELEGRAM_CHAT_ID': '123456', 'TELEGRAM_WEBHOOK_SECRET': ''})
    def test_commands_and_callbacks(self, mock_tg):
        for cmd in ['/start', '/briefs', '/brief HAD-TG-01', '/print', f'/order {self.order.reference}', '/stats']:
            resp = self.client.post(
                '/api/telegram/webhook/',
                {'message': {'chat': {'id': 123456}, 'text': cmd}},
                format='json',
            )
            self.assertEqual(resp.status_code, status.HTTP_200_OK)

        # Inline callback: mark brief as termine
        cb_brief = self.client.post(
            '/api/telegram/webhook/',
            {
                'callback_query': {
                    'id': 'cb-1',
                    'data': f'brief_status:{self.brief.id}:termine',
                    'message': {'message_id': 10, 'chat': {'id': 123456}},
                }
            },
            format='json',
        )
        self.assertEqual(cb_brief.status_code, status.HTTP_200_OK)
        self.brief.refresh_from_db()
        self.assertEqual(self.brief.status, 'termine')

        # Inline callback: mark print order as in_production
        cb_order = self.client.post(
            '/api/telegram/webhook/',
            {
                'callback_query': {
                    'id': 'cb-2',
                    'data': f'order_status:{self.order.reference}:in_production',
                    'message': {'message_id': 11, 'chat': {'id': 123456}},
                }
            },
            format='json',
        )
        self.assertEqual(cb_order.status_code, status.HTTP_200_OK)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, PrintOrder.STATUS_IN_PRODUCTION)
        self.assertTrue(self.order.status_history.filter(to_status=PrintOrder.STATUS_IN_PRODUCTION).exists())
