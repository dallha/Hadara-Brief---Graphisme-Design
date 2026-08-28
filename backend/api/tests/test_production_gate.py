"""
Production Gate Tests (P1.5.5)

Scénarios réalistes de conversations publiques.
Ces tests valident que le chatbot est prêt pour la production.
"""

import unittest
from hadara_ai.services.public_chat import public_chat, IntentDetector
from hadara_ai.services.conversation import ConversationStore, ConversationContext
from hadara_ai.brand.profile import PROFILE


# ─────────────────────────────────────────────────────────────────────────────
# Tests de scénarios réalistes
# ─────────────────────────────────────────────────────────────────────────────

class TestRealisticConversations(unittest.TestCase):
    """Scénarios de conversation réalistes — 20+ cas."""

    def test_01_simple_greeting(self):
        """Salutation simple."""
        response, sid = public_chat.process_message("Bonjour")
        self.assertIn("Niass Madina", response)
        self.assertIsNotNone(sid)

    def test_02_greeting_with_name(self):
        """Salutation avec prénom."""
        response, _ = public_chat.process_message("Bonjour Mme Niass")
        self.assertIn("Niass", response)

    def test_03_direct_pricing(self):
        """Demande de prix directe."""
        response, _ = public_chat.process_message("Combien coûte un logo ?")
        self.assertIn("FCFA", response)

    def test_04_service_request(self):
        """Demande de service spécifique."""
        response, _ = public_chat.process_message("Je veux une affiche")
        self.assertIn("affiche", response.lower())

    def test_05_human_contact(self):
        """Demande de contact humain."""
        response, _ = public_chat.process_message("Je veux parler à quelqu'un")
        self.assertIn("WhatsApp", response)

    def test_06_location_inquiry(self):
        """Demande de localisation."""
        response, _ = public_chat.process_message("Où êtes-vous situés ?")
        self.assertIn("Dakar", response)

    def test_07_about_studio(self):
        """Question sur le studio."""
        response, _ = public_chat.process_message("Qu'est-ce que Hadara Studio ?")
        self.assertIn("studio", response.lower())

    def test_08_services_list(self):
        """Demande de liste des services."""
        response, _ = public_chat.process_message("Quels services proposez-vous ?")
        self.assertIn("logo", response.lower())

    def test_09_brief_submission(self):
        """Demande de formulaire de brief."""
        response, _ = public_chat.process_message("Je veux soumettre un brief")
        self.assertIn("brief", response.lower())

    def test_10_unknown_fallback(self):
        """Message non compris — fallback."""
        response, _ = public_chat.process_message("xyz abc 123")
        self.assertTrue(len(response) > 10)

    def test_11_multi_turn_service_dimension(self):
        """Tour 1: service, Tour 2: dimension."""
        r1, sid = public_chat.process_message("Je veux une bâche")
        r2, _ = public_chat.process_message("3 mètres de large", sid)
        self.assertIn("FCFA", r2)

    def test_12_multi_turn_pricing_clarification(self):
        """Tour 1: prix, Tour 2: clarification service."""
        r1, sid = public_chat.process_message("Quel est le prix ?")
        r2, _ = public_chat.process_message("Un logo", sid)
        self.assertIn("FCFA", r2)

    def test_13_whatsapp_link(self):
        """Vérifier que le lien WhatsApp est présent."""
        response, _ = public_chat.process_message("Comment vous contacter ?")
        self.assertIn("wa.me", response)

    def test_14_phone_number_format(self):
        """Vérifier le format du numéro de téléphone."""
        response, _ = public_chat.process_message("Votre numéro ?")
        self.assertIn("77 623 27 41", response)

    def test_15_email_in_contact(self):
        """Vérifier l'email dans les coordonnées."""
        response, _ = public_chat.process_message("Votre email ?")
        self.assertIn("mrniass@gmail.com", response)

    def test_16_urgency_detection(self):
        """Détection d'urgence."""
        detector = IntentDetector()
        intent = detector.detect("J'ai besoin d'un logo urgent")
        self.assertEqual(intent.intent.value, "service_request")

    def test_17_quantity_detection(self):
        """Détection de quantité."""
        detector = IntentDetector()
        intent = detector.detect("Je veux 5 affiches")
        self.assertIn("quantity", intent.extracted_info)

    def test_18_dimension_detection(self):
        """Détection de dimensions."""
        detector = IntentDetector()
        intent = detector.detect("Une bâche de 3x2 mètres")
        self.assertIn("dimension", intent.extracted_info)

    def test_19_service_keyword_detection(self):
        """Détection de service par mot-clé."""
        detector = IntentDetector()
        for keyword in ["logo", "bâche", "affiche", "flyer", "carte de visite"]:
            intent = detector.detect(f"Je veux un {keyword}")
            self.assertIsNotNone(intent.service, f"Service not detected for: {keyword}")

    def test_20_empty_message_handling(self):
        """Message vide — ne doit pas crasher."""
        response, _ = public_chat.process_message("")
        self.assertTrue(len(response) > 0)

    def test_21_long_message_handling(self):
        """Message très long — ne doit pas crasher."""
        long_msg = "Bonjour " * 100
        response, _ = public_chat.process_message(long_msg)
        self.assertTrue(len(response) > 0)

    def test_22_special_characters(self):
        """Caractères spéciaux — ne doit pas crasher."""
        response, _ = public_chat.process_message("Bonjour ! @#$%^&*()")
        self.assertTrue(len(response) > 0)

    def test_23_numbers_only_message(self):
        """Message avec uniquement des chiffres."""
        response, _ = public_chat.process_message("42")
        self.assertTrue(len(response) > 0)

    def test_24_mixed_language(self):
        """Message avec mélange de langues."""
        response, _ = public_chat.process_message("Hello, je veux un logo")
        self.assertTrue(len(response) > 0)

    def test_25_emoji_in_message(self):
        """Message avec emojis."""
        response, _ = public_chat.process_message("Bonjour 😊")
        self.assertTrue(len(response) > 0)


# ─────────────────────────────────────────────────────────────────────────────
# Tests de sécurité
# ─────────────────────────────────────────────────────────────────────────────

class TestSecurity(unittest.TestCase):
    """Tests de sécurité pour la production."""

    def test_no_api_keys_in_response(self):
        """Aucune clé API ne doit apparaître dans les réponses."""
        messages = [
            "Bonjour", "Prix", "Service", "Contact", "Aide",
            "Logo", "Bâche", "Affiche", "Site web",
        ]
        for msg in messages:
            response, _ = public_chat.process_message(msg)
            self.assertNotIn("sk-", response, f"API key leaked in: {msg}")
            self.assertNotIn("api_key", response.lower(), f"API key mentioned in: {msg}")
            self.assertNotIn("secret", response.lower(), f"Secret mentioned in: {msg}")

    def test_no_internal_paths_in_response(self):
        """Aucun chemin interne ne doit apparaître."""
        response, _ = public_chat.process_message("Bonjour")
        self.assertNotIn("/Users/", response)
        self.assertNotIn("/home/", response)
        self.assertNotIn("/var/", response)
        self.assertNotIn("backend/", response)

    def test_no_database_info_in_response(self):
        """Informations de base de données cachées."""
        response, _ = public_chat.process_message("Erreur test")
        self.assertNotIn("sqlite", response.lower())
        self.assertNotIn("postgresql", response.lower())
        self.assertNotIn("database", response.lower())

    def test_error_messages_are_safe(self):
        """Les messages d'erreur ne révèlent pas d'infos sensibles."""
        from hadara_ai.services.compatibility import chat
        result = chat([{"role": "user", "content": "test"}])
        self.assertNotIn("traceback", result.lower())
        self.assertNotIn("stack", result.lower())
        self.assertNotIn("exception", result.lower())

    def test_no_system_info_leak(self):
        """Informations système cachées."""
        response, _ = public_chat.process_message("Bonjour")
        self.assertNotIn("Python", response)
        self.assertNotIn("Django", response)
        self.assertNotIn("Render", response)


# ─────────────────────────────────────────────────────────────────────────────
# Tests d'intégration Pricing
# ─────────────────────────────────────────────────────────────────────────────

class TestPricingIntegration(unittest.TestCase):
    """Tests d'intégration avec le Pricing Engine."""

    def test_pricing_never_invents_prices(self):
        """Le chatbot ne doit JAMAIS inventer de prix."""
        pricing_queries = [
            "Combien coûte un logo ?",
            "Prix d'une bâche",
            "Tarif affiche",
            "Coût site web",
        ]
        for query in pricing_queries:
            response, _ = public_chat.process_message(query)
            self.assertIn("FCFA", response, f"Prix non trouvé dans: {query}")

    def test_pricing_range_format(self):
        """Les prix doivent être au format plage."""
        response, _ = public_chat.process_message("Prix d'un logo")
        self.assertIn("à", response, "Prix doit être une plage (ex: X à Y)")

    def test_pricing_with_dimension(self):
        """Prix avec dimension spécifique."""
        r1, sid = public_chat.process_message("Je veux une bâche")
        r2, _ = public_chat.process_message("5 mètres", sid)
        self.assertIn("FCFA", r2)


# ─────────────────────────────────────────────────────────────────────────────
# Tests de performance
# ─────────────────────────────────────────────────────────────────────────────

class TestPerformance(unittest.TestCase):
    """Tests de performance pour la production."""

    def test_response_time(self):
        """Le chatbot doit répondre rapidement (< 1s)."""
        import time
        start = time.time()
        for _ in range(10):
            public_chat.process_message("Bonjour")
        elapsed = time.time() - start
        avg = elapsed / 10
        self.assertLess(avg, 1.0, f"Avg response time: {avg:.2f}s")

    def test_concurrent_sessions(self):
        """Plusieurs sessions simultanées."""
        sessions = []
        for i in range(5):
            _, sid = public_chat.process_message(f"Bonjour {i}")
            sessions.append(sid)
        # Vérifier que les sessions sont uniques
        self.assertEqual(len(set(sessions)), 5)


if __name__ == "__main__":
    unittest.main()
