import json
import shutil
import tempfile
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from api.models import BillingDocument, Client

from .models import (
    PrintBranch,
    PrintOrder,
    PrintOrderFile,
    PrintOrderStatusHistory,
    PrintQuote,
    PrintShop,
    PrintShopMembership,
)

User = get_user_model()


class PrintShopsAPITests(APITestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp(prefix='printshops_test_media_')
        self.media_override = override_settings(PRIVATE_MEDIA_ROOT=self.temp_media)
        self.media_override.enable()
        self.addCleanup(self._cleanup_media)

        # Shop A & Branch A
        self.shop_a = PrintShop.objects.create(
            name='Imprimerie Alpha',
            slug='alpha-print',
            phone='+221771112233',
            email='alpha@example.com',
            currency='XOF',
            max_file_size_mb=5,
        )
        self.branch_a = PrintBranch.objects.create(
            shop=self.shop_a,
            name='Agence Plateau',
            slug='alpha-plateau',
            address='Avenue Pompidou, Dakar',
            phone='+221338001122',
            opening_hours='08h - 19h',
            available_options={
                'formats': ['A4', 'A3', 'Flyer A5'],
                'finishes': ['pelliculage', 'reliure'],
            },
        )

        # Shop B & Branch B (for multi-tenant isolation)
        self.shop_b = PrintShop.objects.create(
            name='Imprimerie Beta',
            slug='beta-print',
            phone='+221774445566',
        )
        self.branch_b = PrintBranch.objects.create(
            shop=self.shop_b,
            name='Agence Almadies',
            slug='beta-almadies',
        )

        # Users & Memberships for Shop A
        self.owner_a = User.objects.create_user('owner_a', 'owner_a@example.com', 'pass1234!')
        self.manager_a = User.objects.create_user('manager_a', 'manager_a@example.com', 'pass1234!')
        self.operator_a = User.objects.create_user('operator_a', 'operator_a@example.com', 'pass1234!')

        self.mem_owner_a = PrintShopMembership.objects.create(
            user=self.owner_a, shop=self.shop_a, branch=self.branch_a, role=PrintShopMembership.ROLE_OWNER
        )
        self.mem_manager_a = PrintShopMembership.objects.create(
            user=self.manager_a, shop=self.shop_a, branch=self.branch_a, role=PrintShopMembership.ROLE_MANAGER
        )
        self.mem_operator_a = PrintShopMembership.objects.create(
            user=self.operator_a, shop=self.shop_a, branch=self.branch_a, role=PrintShopMembership.ROLE_OPERATOR
        )

        # User & Membership for Shop B
        self.owner_b = User.objects.create_user('owner_b', 'owner_b@example.com', 'pass1234!')
        self.mem_owner_b = PrintShopMembership.objects.create(
            user=self.owner_b, shop=self.shop_b, branch=self.branch_b, role=PrintShopMembership.ROLE_OWNER
        )

    def _cleanup_media(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _login(self, username, password='pass1234!'):
        resp = self.client.post(
            '/api/printshops/auth/login/',
            {'username': username, 'password': password},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        return resp.data['token']

    def _auth_headers(self, token):
        return {'HTTP_AUTHORIZATION': f'Bearer {token}'}

    def _make_pdf(self, name='doc.pdf', content=b'%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'):
        return SimpleUploadedFile(name, content, content_type='application/pdf')

    def _make_png(self, name='image.png'):
        return SimpleUploadedFile(name, b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR', content_type='image/png')

    def _make_docx(self, name='brief.docx'):
        return SimpleUploadedFile(
            name,
            b'PK\x03\x04\x14\x00\x00\x00\x08\x00word/document.xml',
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )

    def _create_public_order(self, branch_slug='alpha-plateau', files=None):
        if files is None:
            files = [self._make_pdf(), self._make_png()]
        payload = {
            'customer_name': 'Aminata Diop',
            'customer_phone': '+221 77 999 88 77',
            'customer_email': 'aminata@example.com',
            'instructions': 'Impression urgente svp',
            'items': json.dumps([
                {
                    'document_type': 'Flyer',
                    'format_name': 'A5',
                    'color_mode': 'color',
                    'sides': 'double',
                    'paper_type': 'Couché 170g',
                    'finishing_options': ['pelliculage'],
                    'quantity': 200,
                }
            ]),
            'files': files,
        }
        return self.client.post(
            f'/api/printshops/public/branches/{branch_slug}/orders/',
            payload,
            format='multipart',
        )

    def test_public_branch_detail(self):
        resp = self.client.get('/api/printshops/public/branches/alpha-plateau/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['branch']['slug'], 'alpha-plateau')
        self.assertEqual(resp.data['shop']['name'], 'Imprimerie Alpha')
        self.assertEqual(resp.data['max_file_size_mb'], 5)
        self.assertIn('pdf', resp.data['accepted_formats'])
        self.assertIn('formats', resp.data['available_options'])

    def test_public_order_multi_file_upload_and_tracking(self):
        resp = self._create_public_order(
            files=[self._make_pdf('flyer.pdf'), self._make_png('logo.png'), self._make_docx('notes.docx')]
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertEqual(resp.data['status'], PrintOrder.STATUS_NEW)
        self.assertEqual(resp.data['files_count'], 3)
        self.assertEqual(resp.data['items_count'], 1)
        ref = resp.data['reference']
        token = resp.data['tracking_token']

        # Verify DB state & initial history
        order = PrintOrder.objects.get(reference=ref)
        self.assertEqual(order.files.count(), 3)
        history = order.status_history.first()
        self.assertEqual(history.from_status, '')
        self.assertEqual(history.to_status, PrintOrder.STATUS_NEW)

        # Public tracking without token fails
        bad_track = self.client.get(f'/api/printshops/public/orders/{ref}/')
        self.assertEqual(bad_track.status_code, status.HTTP_404_NOT_FOUND)

        # Public tracking with token succeeds and hides stored_path
        track = self.client.get(f'/api/printshops/public/orders/{ref}/?token={token}')
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        self.assertEqual(track.data['reference'], ref)
        self.assertEqual(len(track.data['files']), 3)
        for fmeta in track.data['files']:
            self.assertNotIn('stored_path', fmeta)
            self.assertTrue(fmeta['sha256'])

    def test_file_validation_rejects_bad_extension_magic_bytes_and_size(self):
        # Unsupported extension
        bad_ext = SimpleUploadedFile('malware.exe', b'MZ\x90\x00', content_type='application/octet-stream')
        r1 = self._create_public_order(files=[bad_ext])
        self.assertEqual(r1.status_code, status.HTTP_400_BAD_REQUEST)

        # Magic-byte mismatch (.pdf with plain text)
        fake_pdf = SimpleUploadedFile('fake.pdf', b'not-a-real-pdf-file', content_type='application/pdf')
        r2 = self._create_public_order(files=[fake_pdf])
        self.assertEqual(r2.status_code, status.HTTP_400_BAD_REQUEST)

        # Oversized file (> 5MB)
        big_pdf = SimpleUploadedFile('huge.pdf', b'%PDF-' + (b'0' * (6 * 1024 * 1024)), content_type='application/pdf')
        r3 = self._create_public_order(files=[big_pdf])
        self.assertEqual(r3.status_code, status.HTTP_400_BAD_REQUEST)

    def test_private_file_signed_download_and_expiry(self):
        create_resp = self._create_public_order(files=[self._make_pdf('secret.pdf')])
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        order = PrintOrder.objects.get(reference=create_resp.data['reference'])
        order_file = order.files.first()

        token_a = self._login('operator_a')
        url_resp = self.client.get(
            f'/api/printshops/files/{order_file.id}/download-url/',
            **self._auth_headers(token_a),
        )
        self.assertEqual(url_resp.status_code, status.HTTP_200_OK)
        download_url = url_resp.data['download_url']
        self.assertEqual(url_resp.data['expires_in'], 300)

        # Download using signed URL
        dl_resp = self.client.get(download_url)
        self.assertEqual(dl_resp.status_code, status.HTTP_200_OK)
        self.assertIn('attachment', dl_resp['Content-Disposition'])
        body = b''.join(dl_resp.streaming_content)
        self.assertTrue(body.startswith(b'%PDF-1.4'))

        # Tampered token rejected
        bad_dl = self.client.get(f'/api/printshops/files/{order_file.id}/download/?token=tampered')
        self.assertEqual(bad_dl.status_code, status.HTTP_403_FORBIDDEN)

        # Expired token rejected
        with patch('printshops.storage.TimestampSigner.unsign', side_effect=__import__('django.core.signing').core.signing.SignatureExpired('expired')):
            exp_dl = self.client.get(download_url)
            self.assertEqual(exp_dl.status_code, status.HTTP_403_FORBIDDEN)

    def test_multi_tenant_shop_isolation(self):
        create_resp = self._create_public_order(branch_slug='alpha-plateau')
        order_a = PrintOrder.objects.get(reference=create_resp.data['reference'])
        file_a = order_a.files.first()

        token_a = self._login('manager_a')
        quote_resp = self.client.post(
            f'/api/printshops/orders/{order_a.id}/quotes/',
            {'items': [{'designation': 'Flyer A5', 'quantity': 200, 'unit_price': '100.00'}]},
            format='json',
            **self._auth_headers(token_a),
        )
        self.assertEqual(quote_resp.status_code, status.HTTP_201_CREATED)
        quote_id = quote_resp.data['id']

        # Shop B owner cannot see or act on Shop A's resources
        token_b = self._login('owner_b')
        list_b = self.client.get('/api/printshops/orders/', **self._auth_headers(token_b))
        self.assertEqual(list_b.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_b.data), 0)

        self.assertEqual(
            self.client.get(f'/api/printshops/orders/{order_a.id}/', **self._auth_headers(token_b)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(
                f'/api/printshops/orders/{order_a.id}/transition/',
                {'status': PrintOrder.STATUS_IN_PRODUCTION},
                format='json',
                **self._auth_headers(token_b),
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.get(f'/api/printshops/files/{file_a.id}/download-url/', **self._auth_headers(token_b)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(
                f'/api/printshops/quotes/{quote_id}/convert-to-invoice/',
                {},
                format='json',
                **self._auth_headers(token_b),
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                f'/api/printshops/branches/{self.branch_a.id}/',
                {'name': 'Hacked'},
                format='json',
                **self._auth_headers(token_b),
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_role_permissions_operator_manager_owner(self):
        create_resp = self._create_public_order()
        order_a = PrintOrder.objects.get(reference=create_resp.data['reference'])

        token_op = self._login('operator_a')
        token_mgr = self._login('manager_a')
        token_own = self._login('owner_a')

        # Operator cannot create quote, manage branches, or manage team
        self.assertEqual(
            self.client.post(
                f'/api/printshops/orders/{order_a.id}/quotes/',
                {'items': [{'designation': 'Flyer', 'quantity': 1, 'unit_price': '500.00'}]},
                format='json',
                **self._auth_headers(token_op),
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                '/api/printshops/branches/',
                {'name': 'Nouvelle Agence'},
                format='json',
                **self._auth_headers(token_op),
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get('/api/printshops/team/', **self._auth_headers(token_op)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Operator CAN transition order and get WhatsApp link
        trans = self.client.post(
            f'/api/printshops/orders/{order_a.id}/transition/',
            {'status': PrintOrder.STATUS_TO_VERIFY, 'note': 'Vérification en cours'},
            format='json',
            **self._auth_headers(token_op),
        )
        self.assertEqual(trans.status_code, status.HTTP_200_OK)
        self.assertEqual(trans.data['status'], PrintOrder.STATUS_TO_VERIFY)

        wa = self.client.get(
            f'/api/printshops/orders/{order_a.id}/whatsapp-link/',
            **self._auth_headers(token_op),
        )
        self.assertEqual(wa.status_code, status.HTTP_200_OK)
        self.assertTrue(wa.data['whatsapp_url'].startswith('https://wa.me/221779998877?text='))
        self.assertIn(order_a.reference, wa.data['message'])

        # Manager CAN create, update, and delete/archive branch, CANNOT manage team
        branch_resp = self.client.post(
            '/api/printshops/branches/',
            {'name': 'Agence Mermoz'},
            format='json',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(branch_resp.status_code, status.HTTP_201_CREATED)
        created_branch_id = branch_resp.data['id']

        patch_resp = self.client.patch(
            f'/api/printshops/branches/{created_branch_id}/',
            {'name': 'Agence Mermoz 2', 'phone': '+221 33 800 00 00'},
            format='json',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data['name'], 'Agence Mermoz 2')

        # Hard delete branch with no orders
        del_resp = self.client.delete(
            f'/api/printshops/branches/{created_branch_id}/',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(del_resp.data['deleted'])
        self.assertFalse(PrintBranch.objects.filter(id=created_branch_id).exists())

        # Archive branch that has existing orders
        arch_resp = self.client.delete(
            f'/api/printshops/branches/{self.branch_a.id}/',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(arch_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(arch_resp.data['archived'])
        self.branch_a.refresh_from_db()
        self.assertFalse(self.branch_a.is_active)

        self.assertEqual(
            self.client.get('/api/printshops/team/', **self._auth_headers(token_mgr)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Owner CAN list, add, and toggle team members
        team_list = self.client.get('/api/printshops/team/', **self._auth_headers(token_own))
        self.assertEqual(team_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(team_list.data), 3)

        add_member = self.client.post(
            '/api/printshops/team/',
            {'username': 'new_op', 'password': 'secret123!', 'role': 'operator'},
            format='json',
            **self._auth_headers(token_own),
        )
        self.assertEqual(add_member.status_code, status.HTTP_201_CREATED)
        new_mem_id = add_member.data['id']

        toggle = self.client.post(
            '/api/printshops/team/',
            {'membership_id': new_mem_id, 'role': 'manager'},
            format='json',
            **self._auth_headers(token_own),
        )
        self.assertEqual(toggle.status_code, status.HTTP_200_OK)
        self.assertFalse(toggle.data['is_active'])
        self.assertEqual(toggle.data['role'], 'manager')

        del_mem = self.client.delete(
            f'/api/printshops/team/?membership_id={new_mem_id}',
            **self._auth_headers(token_own),
        )
        self.assertEqual(del_mem.status_code, status.HTTP_200_OK)
        self.assertTrue(del_mem.data['deleted'])

    def test_quote_accept_reject_and_convert_to_billing_document(self):
        create_resp = self._create_public_order()
        ref = create_resp.data['reference']
        track_token = create_resp.data['tracking_token']
        order = PrintOrder.objects.get(reference=ref)

        token_mgr = self._login('manager_a')

        # 1. Manager sends quote #1 -> client rejects
        q1 = self.client.post(
            f'/api/printshops/orders/{order.id}/quotes/',
            {
                'items': [{'designation': 'Flyer A5', 'quantity': 200, 'unit_price': '150.00'}],
                'extra_fees': '2000.00',
                'discount_amount': '1000.00',
            },
            format='json',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(q1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(q1.data['total_amount']), Decimal('31000.00'))

        rej = self.client.post(
            f'/api/printshops/public/orders/{ref}/quote-response/',
            {'token': track_token, 'action': 'reject'},
            format='json',
        )
        self.assertEqual(rej.status_code, status.HTTP_200_OK)
        self.assertEqual(rej.data['quote_status'], PrintQuote.STATUS_REJECTED)
        self.assertEqual(rej.data['order_status'], PrintOrder.STATUS_AWAITING_QUOTE)

        # 2. Manager sends quote #2 -> client accepts
        q2 = self.client.post(
            f'/api/printshops/orders/{order.id}/quotes/',
            {
                'items': [{'designation': 'Flyer A5 Promo', 'quantity': 200, 'unit_price': '125.00'}],
                'discount_amount': '500.00',
            },
            format='json',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(q2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(q2.data['total_amount']), Decimal('24500.00'))
        q2_id = q2.data['id']

        acc = self.client.post(
            f'/api/printshops/public/orders/{ref}/quote-response/',
            {'token': track_token, 'action': 'accept'},
            format='json',
        )
        self.assertEqual(acc.status_code, status.HTTP_200_OK)
        self.assertEqual(acc.data['quote_status'], PrintQuote.STATUS_ACCEPTED)
        self.assertEqual(acc.data['order_status'], PrintOrder.STATUS_VALIDATED)

        # 3. Manager converts accepted quote to BillingDocument (FACTURE)
        inv = self.client.post(
            f'/api/printshops/quotes/{q2_id}/convert-to-invoice/',
            {},
            format='json',
            **self._auth_headers(token_mgr),
        )
        self.assertEqual(inv.status_code, status.HTTP_201_CREATED, inv.data)
        self.assertTrue(inv.data['document_number'].startswith('FA-'))
        self.assertEqual(inv.data['total'], 24500)

        doc = BillingDocument.objects.get(id=inv.data['billing_document_id'])
        self.assertEqual(doc.doc_type, BillingDocument.TYPE_FACTURE)
        self.assertEqual(doc.lines.count(), 1)
        self.assertEqual(Client.objects.filter(whatsapp='+221 77 999 88 77').count(), 1)

        quote_obj = PrintQuote.objects.get(id=q2_id)
        self.assertEqual(quote_obj.billing_document_id, doc.id)

    def test_auth_me_logout_and_localized_errors(self):
        token = self._login('owner_a')

        me = self.client.get('/api/printshops/auth/me/', **self._auth_headers(token))
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data['user']['username'], 'owner_a')
        self.assertEqual(me.data['shop']['slug'], 'alpha-print')

        # Logout revokes token
        logout = self.client.post('/api/printshops/auth/logout/', {}, **self._auth_headers(token))
        self.assertEqual(logout.status_code, status.HTTP_200_OK)
        me_after = self.client.get('/api/printshops/auth/me/', **self._auth_headers(token))
        self.assertEqual(me_after.status_code, status.HTTP_401_UNAUTHORIZED)

        # ?lang=ar and ?lang=wo activate language and return localized error responses
        resp_ar = self.client.get('/api/printshops/public/branches/non-existent/?lang=ar')
        self.assertEqual(resp_ar.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(resp_ar['Content-Language'], 'ar')
        self.assertIn('detail', resp_ar.data)

        resp_wo = self.client.get('/api/printshops/public/branches/non-existent/?lang=wo')
        self.assertEqual(resp_wo.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(resp_wo['Content-Language'], 'wo')
        self.assertIn('detail', resp_wo.data)
