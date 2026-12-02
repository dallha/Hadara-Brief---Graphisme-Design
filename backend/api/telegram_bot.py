import html
import os
import threading

import requests
from django.db.models import Sum
from django.utils.translation import gettext as _
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import BillingDocument, Brief, Payment

FRONTEND_URL = os.getenv('FRONTEND_URL', 'https://hadara-design.com').rstrip('/')
BACKEND_URL = os.getenv('BACKEND_URL', 'https://hadara-backend.onrender.com').rstrip('/')

BRIEF_ACTIONABLE_STATUSES = ['nouveau', 'pending', 'acompte_recu', 'en_creation']
PRINT_ACTIONABLE_STATUSES = [
    'new',
    'to_verify',
    'awaiting_quote',
    'validated',
    'in_production',
    'quality_check',
]


def _get_bot_config() -> tuple[str, str, str]:
    return (
        os.getenv('TELEGRAM_BOT_TOKEN', '').strip(),
        os.getenv('TELEGRAM_CHAT_ID', '').strip(),
        os.getenv('TELEGRAM_WEBHOOK_SECRET', '').strip(),
    )


def _telegram_api(method: str, payload: dict, token: str | None = None) -> dict | None:
    bot_token = token or _get_bot_config()[0]
    if not bot_token:
        return None
    try:
        resp = requests.post(
            f'https://api.telegram.org/bot{bot_token}/{method}',
            json=payload,
            timeout=6,
        )
        if resp.ok:
            return resp.json()
    except Exception:
        pass
    return None


def send_telegram_message(
    text: str,
    chat_id: str | None = None,
    reply_markup: dict | None = None,
    parse_mode: str = 'HTML',
    async_send: bool = False,
) -> None:
    token, default_chat_id, _secret = _get_bot_config()
    target_chat = str(chat_id or default_chat_id).strip()
    if not token or not target_chat:
        return

    payload: dict = {
        'chat_id': target_chat,
        'text': text,
        'parse_mode': parse_mode,
        'disable_web_page_preview': True,
    }
    if reply_markup:
        payload['reply_markup'] = reply_markup

    if async_send:
        threading.Thread(target=_telegram_api, args=('sendMessage', payload, token), daemon=True).start()
    else:
        _telegram_api('sendMessage', payload, token)


def _brief_status_label(code: str) -> str:
    labels = {
        'nouveau': _('Nouveau'),
        'pending': _('En attente'),
        'devis_envoye': _('Devis envoyé'),
        'acompte_recu': _('Acompte reçu'),
        'en_creation': _('En création'),
        'validation': _('Validation client'),
        'commande_validee': _('Commande validée'),
        'termine': _('Terminé'),
    }
    return labels.get(code, code)


def _main_menu_markup() -> dict:
    return {
        'inline_keyboard': [
            [
                {'text': _('📋 Briefs à traiter'), 'callback_data': 'nav:briefs'},
                {'text': _('🖨️ GraphistePrint'), 'callback_data': 'nav:print'},
            ],
            [
                {'text': _('📊 Statistiques'), 'callback_data': 'nav:stats'},
                {'text': _('🌐 Ouvrir Admin'), 'url': f'{BACKEND_URL}/api/django-admin/'},
            ],
        ]
    }


def _brief_detail_text_and_markup(brief: Brief) -> tuple[str, dict]:
    title = html.escape(brief.main_title or brief.project_type or '—')
    client = html.escape(brief.client_name or '—')
    org = html.escape(brief.organization or _('Particulier'))
    wa = html.escape(brief.whatsapp or '—')
    budget = html.escape(brief.budget_range or '—')
    deadline = html.escape(brief.desired_delivery_date or '—')
    status_lbl = html.escape(_brief_status_label(brief.status))

    text = (
        f"<b>{html.escape(_('Brief'))} {html.escape(brief.id)}</b>\n"
        f"{html.escape(_('Statut'))}: <b>{status_lbl}</b>\n"
        f"{html.escape(_('Client'))}: {client} ({org})\n"
        f"WhatsApp: <code>{wa}</code>\n"
        f"{html.escape(_('Projet'))}: {title}\n"
        f"{html.escape(_('Budget'))}: {budget} | {html.escape(_('Livraison'))}: {deadline}"
    )
    markup = {
        'inline_keyboard': [
            [
                {'text': _('📤 Devis envoyé'), 'callback_data': f'brief_status:{brief.id}:devis_envoye'},
                {'text': _('💰 Acompte reçu'), 'callback_data': f'brief_status:{brief.id}:acompte_recu'},
            ],
            [
                {'text': _('🎨 En création'), 'callback_data': f'brief_status:{brief.id}:en_creation'},
                {'text': _('✅ Terminé'), 'callback_data': f'brief_status:{brief.id}:termine'},
            ],
            [
                {'text': _('🌐 Ouvrir Admin'), 'url': f'{BACKEND_URL}/api/django-admin/api/brief/{brief.id}/change/'},
                {'text': _('⬅️ Menu'), 'callback_data': 'nav:menu'},
            ],
        ]
    }
    return text, markup


def _order_detail_text_and_markup(order) -> tuple[str, dict]:
    ref = html.escape(order.reference)
    branch_name = html.escape(order.branch.name if order.branch else '—')
    client = html.escape(order.customer_name or '—')
    phone = html.escape(order.customer_phone or '—')
    status_lbl = html.escape(order.get_status_display())
    items_count = order.items.count()
    files_count = order.files.count()

    text = (
        f"<b>{html.escape(_('Commande GraphistePrint'))} {ref}</b>\n"
        f"{html.escape(_('Agence'))}: {branch_name}\n"
        f"{html.escape(_('Statut'))}: <b>{status_lbl}</b>\n"
        f"{html.escape(_('Client'))}: {client} (<code>{phone}</code>)\n"
        f"{html.escape(_('Articles'))}: {items_count} | {html.escape(_('Fichiers'))}: {files_count}"
    )
    markup = {
        'inline_keyboard': [
            [
                {'text': _('🔍 À vérifier'), 'callback_data': f'order_status:{order.reference}:to_verify'},
                {'text': _('🖨️ En production'), 'callback_data': f'order_status:{order.reference}:in_production'},
            ],
            [
                {'text': _('📦 Prête retrait'), 'callback_data': f'order_status:{order.reference}:ready_for_pickup'},
                {'text': _('✅ Livrée'), 'callback_data': f'order_status:{order.reference}:delivered'},
            ],
            [
                {'text': _('🌐 Ouvrir Dashboard'), 'url': f'{FRONTEND_URL}/outils/graphisteprint'},
                {'text': _('⬅️ Menu'), 'callback_data': 'nav:menu'},
            ],
        ]
    }
    return text, markup


def notify_new_brief(brief: Brief) -> None:
    text, markup = _brief_detail_text_and_markup(brief)
    header = f"🆕 <b>{html.escape(_('NOUVEAU BRIEF REÇU'))}</b>\n\n"
    send_telegram_message(header + text, reply_markup=markup, async_send=True)


def notify_brief_client_event(brief: Brief, event_title: str) -> None:
    text, markup = _brief_detail_text_and_markup(brief)
    header = f"🔔 <b>{html.escape(event_title)}</b>\n\n"
    send_telegram_message(header + text, reply_markup=markup, async_send=True)


def notify_new_print_order(order) -> None:
    text, markup = _order_detail_text_and_markup(order)
    header = f"🖨️ <b>{html.escape(_('NOUVELLE COMMANDE GRAPHISTEPRINT'))}</b>\n\n"
    send_telegram_message(header + text, reply_markup=markup, async_send=True)


def notify_print_quote_response(order, quote, action: str) -> None:
    text, markup = _order_detail_text_and_markup(order)
    label = _('DEVIS ACCEPTÉ PAR LE CLIENT') if action == 'accept' else _('DEVIS REFUSÉ PAR LE CLIENT')
    icon = '✅' if action == 'accept' else '❌'
    header = f"{icon} <b>{html.escape(label)}</b> ({html.escape(quote.reference)})\n\n"
    send_telegram_message(header + text, reply_markup=markup, async_send=True)


def notify_payment_received(payment: Payment) -> None:
    doc = payment.billing_document
    doc_num = html.escape(doc.document_number if doc else '—')
    client_name = html.escape(doc.billing_client_name if doc else '—')
    amount = f"{payment.amount:,}".replace(',', ' ')
    method = html.escape(payment.get_method_display())
    text = (
        f"💳 <b>{html.escape(_('PAIEMENT ENREGISTRÉ'))}</b>\n"
        f"{html.escape(_('Document'))}: <b>{doc_num}</b>\n"
        f"{html.escape(_('Client'))}: {client_name}\n"
        f"{html.escape(_('Montant'))}: <b>{amount} FCFA</b> ({method})"
    )
    send_telegram_message(text, reply_markup=_main_menu_markup(), async_send=True)


def _render_briefs_list() -> tuple[str, dict]:
    briefs = list(
        Brief.objects.filter(status__in=BRIEF_ACTIONABLE_STATUSES).order_by('-created_at')[:6]
    )
    if not briefs:
        return f"✅ {html.escape(_('Aucun brief en attente de traitement.'))}", _main_menu_markup()

    lines = [f"📋 <b>{html.escape(_('Briefs à traiter'))} ({len(briefs)})</b>\n"]
    buttons = []
    for b in briefs:
        client = html.escape(b.client_name or '—')
        lines.append(f"• <b>{html.escape(b.id)}</b> — {client} (<i>{html.escape(_brief_status_label(b.status))}</i>)")
        buttons.append([{'text': f"🔎 {b.id} · {b.client_name or ''}"[:40], 'callback_data': f'brief_view:{b.id}'}])
    buttons.append([{'text': _('⬅️ Menu'), 'callback_data': 'nav:menu'}])
    return '\n'.join(lines), {'inline_keyboard': buttons}


def _render_print_orders_list() -> tuple[str, dict]:
    from printshops.models import PrintOrder

    orders = list(
        PrintOrder.objects.filter(status__in=PRINT_ACTIONABLE_STATUSES)
        .select_related('branch')
        .order_by('-created_at')[:6]
    )
    if not orders:
        return f"✅ {html.escape(_('Aucune commande GraphistePrint en attente.'))}", _main_menu_markup()

    lines = [f"🖨️ <b>{html.escape(_('Commandes GraphistePrint à traiter'))} ({len(orders)})</b>\n"]
    buttons = []
    for o in orders:
        branch_lbl = html.escape(o.branch.name if o.branch else '—')
        lines.append(f"• <b>{html.escape(o.reference)}</b> — {html.escape(o.customer_name)} ({branch_lbl})")
        buttons.append([{'text': f"🔎 {o.reference} · {o.customer_name}"[:40], 'callback_data': f'order_view:{o.reference}'}])
    buttons.append([{'text': _('⬅️ Menu'), 'callback_data': 'nav:menu'}])
    return '\n'.join(lines), {'inline_keyboard': buttons}


def _render_stats() -> tuple[str, dict]:
    from printshops.models import PrintOrder

    pending_briefs = Brief.objects.filter(status__in=BRIEF_ACTIONABLE_STATUSES).count()
    total_briefs = Brief.objects.count()
    pending_orders = PrintOrder.objects.filter(status__in=PRINT_ACTIONABLE_STATUSES).count()
    total_orders = PrintOrder.objects.count()

    docs = BillingDocument.objects.exclude(payment_status='annule').exclude(doc_type='proforma')
    factures_total = docs.filter(doc_type='facture').aggregate(total=Sum('total'))['total'] or 0
    avoirs_total = docs.filter(doc_type='avoir').aggregate(total=Sum('total'))['total'] or 0
    ca_facture = factures_total - avoirs_total
    ca_encaisse = (
        Payment.objects.exclude(billing_document__payment_status='annule')
        .filter(billing_document__doc_type='facture')
        .aggregate(total=Sum('amount'))['total']
        or 0
    )

    text = (
        f"📊 <b>{html.escape(_('Statistiques Hadara Studio & GraphistePrint'))}</b>\n\n"
        f"📋 {html.escape(_('Briefs à traiter'))}: <b>{pending_briefs}</b> / {total_briefs}\n"
        f"🖨️ {html.escape(_('Commandes Print actives'))}: <b>{pending_orders}</b> / {total_orders}\n"
        f"💰 {html.escape(_('CA Facturé'))}: <b>{ca_facture:,} FCFA</b>\n".replace(',', ' ')
        + f"✅ {html.escape(_('CA Encaissé'))}: <b>{ca_encaisse:,} FCFA</b>".replace(',', ' ')
    )
    return text, _main_menu_markup()


def _handle_command(text: str, chat_id: str) -> None:
    parts = text.strip().split(maxsplit=1)
    cmd = parts[0].lower().split('@')[0]
    arg = parts[1].strip() if len(parts) > 1 else ''

    if cmd in ('/start', '/help', '/menu'):
        welcome = (
            f"👋 <b>{html.escape(_('Bot Hadara Studio & GraphistePrint'))}</b>\n\n"
            f"{html.escape(_('Commandes disponibles :'))}\n"
            f"• /briefs — {html.escape(_('Briefs à traiter'))}\n"
            f"• /brief &lt;ID&gt; — {html.escape(_('Détail & actions sur un brief'))}\n"
            f"• /print — {html.escape(_('Commandes GraphistePrint à traiter'))}\n"
            f"• /order &lt;REF&gt; — {html.escape(_('Détail & actions sur une commande'))}\n"
            f"• /stats — {html.escape(_('Indicateurs clés'))}"
        )
        send_telegram_message(welcome, chat_id=chat_id, reply_markup=_main_menu_markup())
    elif cmd == '/briefs':
        msg, markup = _render_briefs_list()
        send_telegram_message(msg, chat_id=chat_id, reply_markup=markup)
    elif cmd == '/brief':
        if not arg:
            send_telegram_message(html.escape(_('Usage : /brief HAD-0001')), chat_id=chat_id)
            return
        brief = Brief.objects.filter(id__iexact=arg).first()
        if not brief:
            send_telegram_message(html.escape(_('Brief introuvable.')), chat_id=chat_id)
            return
        msg, markup = _brief_detail_text_and_markup(brief)
        send_telegram_message(msg, chat_id=chat_id, reply_markup=markup)
    elif cmd == '/print':
        msg, markup = _render_print_orders_list()
        send_telegram_message(msg, chat_id=chat_id, reply_markup=markup)
    elif cmd == '/order':
        from printshops.models import PrintOrder

        if not arg:
            send_telegram_message(html.escape(_('Usage : /order GP-2026-000001')), chat_id=chat_id)
            return
        order = PrintOrder.objects.select_related('branch').filter(reference__iexact=arg).first()
        if not order:
            send_telegram_message(html.escape(_('Commande introuvable.')), chat_id=chat_id)
            return
        msg, markup = _order_detail_text_and_markup(order)
        send_telegram_message(msg, chat_id=chat_id, reply_markup=markup)
    elif cmd == '/stats':
        msg, markup = _render_stats()
        send_telegram_message(msg, chat_id=chat_id, reply_markup=markup)
    else:
        send_telegram_message(
            html.escape(_('Commande inconnue. Tapez /help pour voir les commandes.')),
            chat_id=chat_id,
            reply_markup=_main_menu_markup(),
        )


def _handle_callback(callback_query: dict, chat_id: str) -> None:
    from printshops.models import PrintOrder, PrintOrderStatusHistory

    cb_id = callback_query.get('id')
    data = callback_query.get('data') or ''
    message = callback_query.get('message') or {}
    msg_id = message.get('message_id')

    reply_text = None
    reply_markup = None
    toast = _('Mis à jour')

    if data == 'nav:menu':
        reply_text = f"👋 <b>{html.escape(_('Menu Hadara Studio & GraphistePrint'))}</b>"
        reply_markup = _main_menu_markup()
    elif data == 'nav:briefs':
        reply_text, reply_markup = _render_briefs_list()
    elif data == 'nav:print':
        reply_text, reply_markup = _render_print_orders_list()
    elif data == 'nav:stats':
        reply_text, reply_markup = _render_stats()
    elif data.startswith('brief_view:'):
        bid = data.split(':', 1)[1]
        brief = Brief.objects.filter(id=bid).first()
        if brief:
            reply_text, reply_markup = _brief_detail_text_and_markup(brief)
        else:
            toast = _('Brief introuvable.')
    elif data.startswith('brief_status:'):
        _prefix, bid, new_status = data.split(':', 2)
        brief = Brief.objects.filter(id=bid).first()
        if brief:
            brief.status = new_status
            brief.save(update_fields=['status'])
            reply_text, reply_markup = _brief_detail_text_and_markup(brief)
            toast = f"{brief.id} → {_brief_status_label(new_status)}"
        else:
            toast = _('Brief introuvable.')
    elif data.startswith('order_view:'):
        ref = data.split(':', 1)[1]
        order = PrintOrder.objects.select_related('branch').filter(reference=ref).first()
        if order:
            reply_text, reply_markup = _order_detail_text_and_markup(order)
        else:
            toast = _('Commande introuvable.')
    elif data.startswith('order_status:'):
        _prefix, ref, new_status = data.split(':', 2)
        order = PrintOrder.objects.select_related('branch').filter(reference=ref).first()
        valid_statuses = {c[0] for c in PrintOrder.STATUS_CHOICES}
        if order and new_status in valid_statuses:
            old_status = order.status
            if old_status != new_status:
                order.status = new_status
                order.save(update_fields=['status', 'updated_at'])
                PrintOrderStatusHistory.objects.create(
                    order=order,
                    from_status=old_status,
                    to_status=new_status,
                    note=_('Statut mis à jour via Telegram Bot'),
                )
            reply_text, reply_markup = _order_detail_text_and_markup(order)
            toast = f"{order.reference} → {order.get_status_display()}"
        else:
            toast = _('Commande introuvable.')

    if cb_id:
        _telegram_api('answerCallbackQuery', {'callback_query_id': cb_id, 'text': toast})
    if reply_text and msg_id:
        edit_payload: dict = {
            'chat_id': chat_id,
            'message_id': msg_id,
            'text': reply_text,
            'parse_mode': 'HTML',
            'disable_web_page_preview': True,
        }
        if reply_markup:
            edit_payload['reply_markup'] = reply_markup
        _telegram_api('editMessageText', edit_payload)


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def telegram_webhook_view(request):
    """POST /api/telegram/webhook/ — Secure webhook for Telegram Bot commands & callbacks."""
    _token, allowed_chat_id, webhook_secret = _get_bot_config()

    if webhook_secret:
        header_secret = request.headers.get('X-Telegram-Bot-Api-Secret-Token', '')
        if header_secret != webhook_secret:
            return Response({'error': _('Non autorisé')}, status=status.HTTP_403_FORBIDDEN)

    update = request.data if isinstance(request.data, dict) else {}
    message = update.get('message')
    callback_query = update.get('callback_query')

    if message:
        chat_id = str((message.get('chat') or {}).get('id', '')).strip()
        if allowed_chat_id and chat_id != allowed_chat_id:
            return Response({'error': _('Non autorisé')}, status=status.HTTP_403_FORBIDDEN)
        text = (message.get('text') or '').strip()
        if text.startswith('/'):
            _handle_command(text, chat_id)
        return Response({'ok': True}, status=status.HTTP_200_OK)

    if callback_query:
        msg = callback_query.get('message') or {}
        chat_id = str((msg.get('chat') or {}).get('id', '')).strip()
        if allowed_chat_id and chat_id != allowed_chat_id:
            return Response({'error': _('Non autorisé')}, status=status.HTTP_403_FORBIDDEN)
        _handle_callback(callback_query, chat_id)
        return Response({'ok': True}, status=status.HTTP_200_OK)

    return Response({'ok': True}, status=status.HTTP_200_OK)
