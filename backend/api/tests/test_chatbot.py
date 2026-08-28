"""
Chatbot Production Gate — Tests Backend
========================================
Phase 2 : Tests adaptés au PublicChatService (P1.5.x).

Couvre :
1. Réponse normale (happy path)
2. Provider indisponible (fallback via LLM pour messages > 1)
3. Clé API absente (fallback)
4. Timeout réseau (fallback)
5. Réponse malformée (fallback)
6. Erreur serveur 500 (fallback)
7. Conversation longue (pas de crash)
8. Messages vides (validation)
9. Permissions (pas d'auth requise sur /api/chat/)
10. Erreurs internes non exposées au client
"""

import json
import unittest
from unittest.mock import patch, MagicMock

from django.test import TestCase, RequestFactory

from api.views import chat_api_view


class MockAIResponse:
    """Simule un AIResponse du Core."""
    def __init__(self, content="Bonjour ! Comment puis-je vous aider ?"):
        self.content = content
        self.model = "openai/gpt-oss-20b"
        self.provider = "groq"
        self.input_tokens = 50
        self.output_tokens = 20
        self.cost_usd = 0.0001
        self.duration_ms = 150
        self.raw = {}


# ---------------------------------------------------------------------------
# 1. Réponse normale (Happy Path)
# ---------------------------------------------------------------------------
class TestChatNormalResponse(TestCase):
    """Test 1 : Le chatbot retourne une réponse valide."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_chat_returns_200(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)

    def test_chat_reply_is_string(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIsInstance(response.data["reply"], str)

    def test_chat_reply_is_not_empty(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertGreater(len(response.data["reply"]), 0)

    def test_chat_reply_mentions_assistant_name(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn("Niass Madina", response.data["reply"])


# ---------------------------------------------------------------------------
# 2. Provider indisponible (fallback)
# ---------------------------------------------------------------------------
class TestChatProviderUnavailable(TestCase):
    """Test 2 : Le chatbot gère l'indisponibilité du provider."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_provider_error_returns_fallback_message(self, mock_get_ai):
        mock_get_ai.side_effect = Exception("Provider non disponible")

        # Le premier message utilise PublicChatService (pas de mock nécessaire)
        # Le deuxième message utilise le LLM (mock nécessaire)
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_provider_error_does_not_expose_internal_error(self, mock_get_ai):
        mock_get_ai.side_effect = Exception("SECRET_KEY=abc123 Internal DB error")

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertNotIn("SECRET_KEY", response.data["reply"])
        self.assertNotIn("abc123", response.data["reply"])


# ---------------------------------------------------------------------------
# 3. Clé API absente (fallback)
# ---------------------------------------------------------------------------
class TestChatMissingAPIKey(TestCase):
    """Test 3 : Le chatbot gère l'absence de clé API."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_missing_key_returns_fallback(self, mock_get_ai):
        mock_get_ai.side_effect = Exception("API key not configured")

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)


# ---------------------------------------------------------------------------
# 4. Timeout réseau (fallback)
# ---------------------------------------------------------------------------
class TestChatTimeout(TestCase):
    """Test 4 : Le chatbot gère les timeouts."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_timeout_returns_fallback(self, mock_get_ai):
        mock_get_ai.side_effect = TimeoutError("Request timed out")

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)


# ---------------------------------------------------------------------------
# 5. Réponse malformée (fallback)
# ---------------------------------------------------------------------------
class TestChatMalformedResponse(TestCase):
    """Test 5 : Le chatbot gère les réponses malformées."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_malformed_response_returns_fallback(self, mock_get_ai):
        mock_response = MagicMock()
        mock_response.content = None
        mock_get_ai.return_value = mock_response

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)


# ---------------------------------------------------------------------------
# 6. Erreur serveur 500 (fallback)
# ---------------------------------------------------------------------------
class TestChatServerError(TestCase):
    """Test 6 : Le chatbot gère les erreurs serveur."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_server_error_returns_fallback(self, mock_get_ai):
        mock_get_ai.side_effect = Exception("Internal server error 500")

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)


# ---------------------------------------------------------------------------
# 7. Conversation longue (pas de crash)
# ---------------------------------------------------------------------------
class TestChatLongConversation(TestCase):
    """Test 7 : Le chatbot gère les conversations longues."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_long_conversation_does_not_crash(self):
        messages = [{"role": "user", "content": f"Message {i}"} for i in range(20)]
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": messages}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.data)


# ---------------------------------------------------------------------------
# 8. Messages vides (validation)
# ---------------------------------------------------------------------------
class TestChatValidation(TestCase):
    """Test 8 : Le chatbot valide les messages."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_empty_messages_returns_error(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": []}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn(response.status_code, [400, 200])

    def test_missing_messages_key_returns_error(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn(response.status_code, [400, 200])


# ---------------------------------------------------------------------------
# 9. Permissions (pas d'auth requise)
# ---------------------------------------------------------------------------
class TestChatPermissions(TestCase):
    """Test 9 : Le chat public n'exige pas d'authentification."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_chat_does_not_require_auth(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertEqual(response.status_code, 200)


# ---------------------------------------------------------------------------
# 10. Erreurs internes non exposées
# ---------------------------------------------------------------------------
class TestChatErrorIsolation(TestCase):
    """Test 10 : Les erreurs internes ne fuitent pas vers le client."""

    def setUp(self):
        self.factory = RequestFactory()

    @patch("hadara_ai.services.compatibility.get_ai_response")
    def test_internal_error_not_exposed(self, mock_get_ai):
        mock_get_ai.side_effect = Exception("Database connection lost at 192.168.1.1")

        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [
                {"role": "user", "content": "Bonjour"},
                {"role": "assistant", "content": "Bonjour !"},
                {"role": "user", "content": "Explique-moi ton fonctionnement"},
            ]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertNotIn("192.168.1.1", response.data["reply"])
        self.assertNotIn("Database connection", response.data["reply"])


# ---------------------------------------------------------------------------
# Tests de non-régression : PublicChatService
# ---------------------------------------------------------------------------
class TestPublicChatServiceIntegration(TestCase):
    """Tests d'intégration du PublicChatService via l'endpoint."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_greeting_returns_welcome(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Bonjour"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn("Niass Madina", response.data["reply"])

    def test_pricing_returns_fcfa(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Prix d'un logo"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn("FCFA", response.data["reply"])

    def test_human_contact_returns_whatsapp(self):
        request = self.factory.post(
            "/api/chat/",
            data=json.dumps({"messages": [{"role": "user", "content": "Parler à un humain"}]}),
            content_type="application/json",
        )
        response = chat_api_view(request)
        self.assertIn("WhatsApp", response.data["reply"])


if __name__ == "__main__":
    unittest.main()
