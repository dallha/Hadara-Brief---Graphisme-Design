"""
PublicChatService — Assistant commercial intelligent pour le chat public.

Ce module transforme le chatbot de simple FAQ en assistant commercial
capable de :
- Détecter l'intention de l'utilisateur (12 intents)
- Maintenir le contexte conversationnel entre les tours
- Gérer les références implicites ("3 mètres" après "bâche")
- Accumuler les entities (service, dimension, quantité, urgence)
- Fournir des estimations de prix via le Pricing Engine
- Poser des questions ciblées quand l'information est insuffisante
- Répondre aux questions sur le studio, les services, la localisation
- Rediriger vers le brief uniquement quand nécessaire

Architecture :
    message 1: "Je veux une bâche"
        → intent=SERVICE_REQUEST, service=bache
    message 2: "3 mètres"
        → intent=CLARIFICATION, entities={dimension: "3m"}
    message 3: "Et pour 2 exemplaires ?"
        → intent=CLARIFICATION, entities={dimension: "3m", quantity: 2}
    message 4: "Quel est le prix ?"
        → intent=PRICING, service=bache, entities={dimension: "3m", quantity: 2}

    Le Pricing Engine reste souverain. Le LLM ne fabrique jamais de prix.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from enum import Enum
from typing import Optional

from django.utils.translation import gettext as _

from hadara_ai.brand.profile import PROFILE, Service
from hadara_ai.services.conversation import (
    ConversationContext,
    ConversationEntities,
    ConversationPhase,
    conversation_store,
)

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Intent Detection
# ─────────────────────────────────────────────────────────────────────────────

class Intent(Enum):
    GREETING = "greeting"
    SERVICE_REQUEST = "service_request"
    PRICING = "pricing"
    PRICING_CLARIFICATION = "pricing_clarification"
    CLARIFICATION = "clarification"
    SERVICES = "services"
    ABOUT_STUDIO = "about_studio"
    LOCATION = "location"
    CONTACT = "contact"
    BRIEF = "brief"
    HUMAN_CONTACT = "human_contact"
    FAQ = "faq"
    UNKNOWN = "unknown"


@dataclass
class DetectedIntent:
    intent: Intent
    service: Optional[Service] = None
    confidence: float = 0.0
    extracted_info: Optional[dict] = None
    needs_clarification: bool = False


# Mots-clés pour la détection d'intention
PRICING_KEYWORDS = [
    "prix", "price", "coût", "cout", "tarif", "combien", "fcfa",
    "budget", "estimation", "devis", "coute", "coûte",
    "cher", "pas cher", "abordable", "gratuit", "payant",
]

ABOUT_KEYWORDS = [
    "studio", "hadara", "qui êtes", "qui es tu", "présentation",
    "about", "histoire", "equipe", "équipe", "fondateur",
]

LOCATION_KEYWORDS = [
    "adresse", "localisation", "situé", "situ",
    "quartier", "ville", "pays",
]

CONTACT_KEYWORDS = [
    "téléphone", "telephone", "email", "mail", "whatsapp",
    "numéro", "numero", "contacter", "joindre", "coordonnée",
]

HUMAN_KEYWORDS = [
    "humain", "personne", "parler", "appeler", "discuter",
    "appel", "vraie personne", "真人",
]

GREETING_KEYWORDS = [
    "bonjour", "bonsoir", "salut", "hello", "hey", "coucou",
    "rebonjour", "salutations", "bonne journée",
]

BRIEF_KEYWORDS = [
    "brief", "formulaire", "soumettre", "envoyer mon projet",
    "commencer", "démarrer", "lancer", "commander",
]


class IntentDetector:
    """Détecte l'intention de l'utilisateur à partir de son message."""

    def detect(
        self, message: str, context: Optional[ConversationContext] = None
    ) -> DetectedIntent:
        """Analyse le message et retourne l'intention détectée."""
        lower = message.lower().strip()

        # Si on a un contexte et qu'on attend une clarification
        if context and context.is_awaiting_clarification():
            clarification = self._detect_clarification(lower, context)
            if clarification:
                return clarification

        # 1. Salutation (priorité haute si message court)
        if any(kw in lower for kw in GREETING_KEYWORDS):
            if len(lower.split()) <= 4:
                return DetectedIntent(intent=Intent.GREETING, confidence=0.9)

        # 2. Contact humain
        if any(kw in lower for kw in HUMAN_KEYWORDS):
            return DetectedIntent(intent=Intent.HUMAN_CONTACT, confidence=0.85)

        # 3. Brief / formulaire
        if any(kw in lower for kw in BRIEF_KEYWORDS):
            return DetectedIntent(intent=Intent.BRIEF, confidence=0.8)

        # 4. Localisation
        if any(kw in lower for kw in LOCATION_KEYWORDS):
            return DetectedIntent(intent=Intent.LOCATION, confidence=0.85)

        # 5. Contact / coordonnées
        if any(kw in lower for kw in CONTACT_KEYWORDS):
            return DetectedIntent(intent=Intent.CONTACT, confidence=0.85)

        # 6. À propos du studio
        if any(kw in lower for kw in ABOUT_KEYWORDS):
            return DetectedIntent(intent=Intent.ABOUT_STUDIO, confidence=0.8)

        # 7. Détection de service (via BusinessProfile)
        detected_service = PROFILE.services.find_by_keyword(lower)

        # 8. Demande de prix
        has_pricing_keyword = any(kw in lower for kw in PRICING_KEYWORDS)

        if has_pricing_keyword and detected_service:
            return DetectedIntent(
                intent=Intent.PRICING,
                service=detected_service,
                confidence=0.9,
                extracted_info=self._extract_info(lower),
            )
        elif has_pricing_keyword:
            # Si on a un contexte avec un service, utiliser ce service
            if context and context.entities.service:
                return DetectedIntent(
                    intent=Intent.PRICING,
                    service=context.entities.service,
                    confidence=0.85,
                    extracted_info=self._extract_info(lower),
                )
            return DetectedIntent(
                intent=Intent.PRICING,
                confidence=0.7,
                extracted_info=self._extract_info(lower),
            )

        # 9. Demande de service spécifique
        if detected_service:
            # Vérifier si c'est une demande ou juste une mention
            is_request = any(w in lower for w in [
                "veux", "besoin", "cherche", "want", "need",
                "pour", "afin", "créer", "faire", "réaliser",
                "demander", "obtenir", "avoir", "commander",
                "de", "avec",
            ])
            if is_request:
                return DetectedIntent(
                    intent=Intent.SERVICE_REQUEST,
                    service=detected_service,
                    confidence=0.85,
                    extracted_info=self._extract_info(lower),
                )
            else:
                return DetectedIntent(
                    intent=Intent.SERVICES,
                    service=detected_service,
                    confidence=0.7,
                )

        # 10. Liste des services
        list_keywords = [
            "services", "proposez", "offrez", "qu'est-ce", "quoi",
            "liste", "catalogue", "tout", "tous",
        ]
        if any(kw in lower for kw in list_keywords):
            return DetectedIntent(intent=Intent.SERVICES, confidence=0.7)

        # 11. FAQ (fallback)
        return self._detect_faq(lower)

    def _detect_faq(self, text: str) -> DetectedIntent:
        """Détecte les questions FAQ courantes."""
        for question, answer in PROFILE.knowledge.faq:
            # Vérifier si le message correspond à une question FAQ
            question_words = question.lower().split()
            matches = sum(1 for w in question_words if w in text)
            if matches >= 2:
                return DetectedIntent(intent=Intent.FAQ, confidence=0.7)

        return DetectedIntent(intent=Intent.UNKNOWN, confidence=0.3)

    def _detect_clarification(
        self, text: str, context: ConversationContext
    ) -> Optional[DetectedIntent]:
        """Détecte les clarifications dans le contexte d'une conversation."""
        # Extraire les nouvelles entities
        new_info = self._extract_info(text)

        # Si on a des nouvelles entities, c'est une clarification
        if new_info:
            return DetectedIntent(
                intent=Intent.CLARIFICATION,
                service=context.entities.service,
                confidence=0.8,
                extracted_info=new_info,
            )

        # Si c'est un message court sans intent clair, c'est probablement
        # une réponse à une question de clarification
        if len(text.split()) <= 5:
            # Vérifier si c'est un nombre (dimension, quantité)
            if re.search(r"\d+", text):
                return DetectedIntent(
                    intent=Intent.CLARIFICATION,
                    service=context.entities.service,
                    confidence=0.75,
                    extracted_info=self._extract_info(text),
                )

            # Vérifier si c'est une réponse courte (oui, non, etc.)
            short_answers = ["oui", "non", "ok", "d'accord", "merci", "super"]
            if text in short_answers:
                return DetectedIntent(
                    intent=Intent.CLARIFICATION,
                    service=context.entities.service,
                    confidence=0.7,
                    extracted_info={},
                )

        return None

    def _extract_info(self, text: str) -> dict:
        """Extrait les informations exploitables du message."""
        info = {}

        # Détecter les dimensions (ex: "3m", "3 m", "100x200", "3x2m")
        dim_patterns = [
            r"(\d+)\s*[mM]\s+(?:de\s+)?(?:large|hauteur|longueur|côté|cote)",
            r"(\d+)\s*[mMx×]\s*(\d+)?\s*[mM]?",
            r"(\d+)\s*[xX×]\s*(\d+)",
        ]
        for pattern in dim_patterns:
            dim_match = re.search(pattern, text)
            if dim_match:
                info["dimension"] = dim_match.group(0)
                break

        # Détecter les quantités
        qty_patterns = [
            r"(\d+)\s*(?:pièce|piece|exemplaire|unité|unit|nb)",
            r"(\d+)\s*(?:x|×)\s*(?:pièce|piece)",
            r"(\d+)\s+(?:logo|affiche|bâche|bache|flyer|carte|dépliant|depliant|brochure)",
        ]
        for pattern in qty_patterns:
            qty_match = re.search(pattern, text)
            if qty_match:
                info["quantity"] = int(qty_match.group(1))
                break

        # Détecter l'urgence
        urgency_keywords = {
            "tres_urgent": ["urgent", "demain", "immédiat", "asap", "48h", "24h"],
            "urgent": ["cette semaine", "vite", "rapidement", "assez vite"],
            "rapide": ["bientôt", "prochainement", "2 semaines", "vite"],
        }
        for level, keywords in urgency_keywords.items():
            if any(kw in text for kw in keywords):
                info["urgency"] = level
                break

        # Détecter le contexte événementiel
        event_keywords = [
            "événement", "evenement", "fête", "fete", "concert",
            "conférence", "conference", "séminaire", "seminaire",
            "lancement", "inauguration", "promotion",
        ]
        if any(kw in text for kw in event_keywords):
            info["context"] = "event"

        return info


# ─────────────────────────────────────────────────────────────────────────────
# Pricing Integration
# ─────────────────────────────────────────────────────────────────────────────

class PricingIntegration:
    """Intègre le Pricing Engine dans le flux de chat."""

    def get_estimate(self, service: Service, extra_info: Optional[dict] = None) -> dict:
        """Retourne une estimation de prix pour un service."""
        from api.pricing_engine import HadaraPricingEngine

        engine = HadaraPricingEngine()
        brief = self._create_minimal_brief(service, extra_info)
        result = engine.calculate(brief)

        return {
            "service_key": service.key,
            "service_name": service.name,
            "price_min": result.get("prix_min_fcfa", service.price_min),
            "price_max": result.get("prix_max_fcfa", service.price_max),
            "delay_min": result.get("delai_min_jours", service.delay_min_days),
            "delay_max": result.get("delai_max_jours", service.delay_max_days),
            "complexity": result.get("score_complexite", 5),
        }

    def _create_minimal_brief(self, service: Service, extra_info: Optional[dict] = None):
        """Crée un objet Brief minimal pour le Pricing Engine."""
        class MinimalBrief:
            def __init__(self, svc, info):
                self.client_name = "Chat Public"
                self.project_type = svc.key
                self.project_type_custom = ""
                self.context_description = f"Demande depuis le chat public"
                self.primary_objective = ""
                self.target_audience = ""
                self.technical_format = ""
                self.budget_range = "non_defini"
                self.desired_delivery_date = ""
                self.style_preferences = []
                self.preferred_colors = []
                self.main_title = ""
                self.whatsapp = ""
                self.email = ""
                self.reference_links = ""
                self.full_text_content = ""
                self.critical_deadline = ""

                if info:
                    if info.get("urgency"):
                        self.critical_deadline = info["urgency"]
                    if info.get("context") == "event":
                        self.context_description = "Projet événementiel"

        return MinimalBrief(service, extra_info or {})


# ─────────────────────────────────────────────────────────────────────────────
# Response Generator
# ─────────────────────────────────────────────────────────────────────────────

class ResponseGenerator:
    """Génère les réponses du chatbot en fonction de l'intention détectée."""

    def generate_greeting(self) -> str:
        return _(
            "Bonjour ! 👋 Je suis %(assistant_name)s, "
            "%(assistant_role)s.\n\n"
            "Je peux vous renseigner sur nos services et vous donner "
            "une estimation pour votre projet.\n\n"
            "Que recherchez-vous ?\n\n"
            "💡 **Exemples** : « Je veux un logo », « Prix d'une bâche », "
            "« Où êtes-vous ? »"
        ) % {
            "assistant_name": PROFILE.identity.assistant_name,
            "assistant_role": PROFILE.identity.assistant_role,
        }

    def generate_service_request(
        self, service: Service, extra_info: Optional[dict] = None
    ) -> str:
        """Répond à une demande de service spécifique."""
        # Si on a assez d'infos, donner une estimation
        if extra_info and (extra_info.get("dimension") or extra_info.get("quantity")):
            from hadara_ai.services.public_chat import pricing_integration
            estimate = pricing_integration.get_estimate(service, extra_info)
            return self._format_pricing_response(estimate, extra_info)

        # Sinon, poser des questions ciblées
        return self._ask_clarification_questions(service)

    def _ask_clarification_questions(self, service: Service) -> str:
        """Pose des questions ciblées pour un service."""
        return _(
            "**%(name)s** — excellent choix !\n\n"
            "Fourchette de base : **%(price_min)s à %(price_max)s FCFA**\n"
            "Délai estimé : %(delay_min)s à %(delay_max)s jours\n\n"
            "Pour affiner l'estimation, précisez-moi :\n\n"
            "1️⃣ **Dimensions** : quelle taille ? (ex: 3x2m)\n"
            "2️⃣ **Quantité** : combien d'exemplaires ?\n"
            "3️⃣ **Délai** : date souhaitée ?\n\n"
            "💬 *Répondez avec les dimensions ou la quantité, "
            "je calculerai automatiquement !*\n\n"
            "📋 Ou [remplissez notre brief](/brief) pour un devis complet."
        ) % {
            "name": service.name,
            "price_min": f"{service.price_min:,}",
            "price_max": f"{service.price_max:,}",
            "delay_min": service.delay_min_days,
            "delay_max": service.delay_max_days,
        }

    def generate_pricing(
        self, service: Optional[Service], extra_info: Optional[dict] = None
    ) -> str:
        """Donne une estimation de prix."""
        if service:
            from hadara_ai.services.public_chat import pricing_integration
            estimate = pricing_integration.get_estimate(service, extra_info)
            return self._format_pricing_response(estimate, extra_info)
        else:
            return self._ask_for_service_type()

    def _format_pricing_response(
        self, estimate: dict, extra_info: Optional[dict] = None
    ) -> str:
        """Formate une réponse avec estimation de prix."""
        price_min = estimate["price_min"]
        price_max = estimate["price_max"]
        delay_min = estimate["delay_min"]
        delay_max = estimate["delay_max"]
        service_name = estimate["service_name"]

        response = _(
            "**Estimation pour %(service_name)s**\n\n"
            "💰 **Prix estimé : %(price_min)s à %(price_max)s FCFA**\n"
            "📅 **Délai : %(delay_min)s à %(delay_max)s jours ouvrables**\n\n"
        ) % {
            "service_name": service_name,
            "price_min": f"{price_min:,}",
            "price_max": f"{price_max:,}",
            "delay_min": delay_min,
            "delay_max": delay_max,
        }

        if extra_info:
            if extra_info.get("urgency") == "tres_urgent":
                response += _(
                    "⚠️ Pour un projet urgent (< 48h), des majorations "
                    "peuvent s'appliquer.\n\n"
                )
            if extra_info.get("dimension"):
                response += _("📏 Format détecté : %(dimension)s\n\n") % {
                    "dimension": extra_info["dimension"]
                }
            if extra_info.get("quantity"):
                response += _("📦 Quantité : %(quantity)s exemplaire(s)\n\n") % {
                    "quantity": extra_info["quantity"]
                }

        response += _(
            "Ces tarifs sont indicatifs et peuvent varier selon les "
            "spécifications exactes.\n\n"
            "📋 **Pour un devis définitif** :\n"
            "• [Remplissez notre brief](/brief)\n"
            "• 📞 WhatsApp : [%(phone)s]"
            "(https://wa.me/%(whatsapp)s)\n\n"
            "💬 *Autre question ? Je suis là !*"
        ) % {
            "phone": PROFILE.contacts.phone_primary,
            "whatsapp": PROFILE.contacts.whatsapp_primary.replace("+", ""),
        }

        return response

    def _ask_for_service_type(self) -> str:
        """Demande de préciser le type de service."""
        return _(
            "Je peux vous donner une estimation ! "
            "Quel type de projet recherchez-vous ?\n\n"
            "🎨 **Identité visuelle** : logo, charte, branding\n"
            "📢 **Supports** : affiche, bâche, flyer\n"
            "💻 **Digital** : réseaux sociaux, site web\n\n"
            "Ou décrivez-moi votre projet et je vous oriente."
        )

    def generate_services_list(self, service: Optional[Service] = None) -> str:
        """Retourne la liste des services ou un service spécifique."""
        if service:
            return _(
                "**%(name)s**\n\n"
                "%(description)s\n\n"
                "💰 Fourchette : %(price_min)s - %(price_max)s FCFA\n"
                "📅 Délai : %(delay_min)s à %(delay_max)s jours\n\n"
                "Souhaitez-vous une estimation ?"
            ) % {
                "name": service.name,
                "description": service.description,
                "price_min": f"{service.price_min:,}",
                "price_max": f"{service.price_max:,}",
                "delay_min": service.delay_min_days,
                "delay_max": service.delay_max_days,
            }

        categories = PROFILE.services.get_categories()
        response = _("**Nos services**\n\n")

        for category, services in categories.items():
            response += f"**{category}**\n"
            for s in services:
                response += f"• {s.name} ({s.price_min:,} - {s.price_max:,} FCFA)\n"
            response += "\n"

        response += _("Pour un devis, demandez-moi une estimation !")
        return response

    def generate_about_studio(self) -> str:
        """Informations sur le Studio Hadara."""
        return _(
            "**%(brand_name)s**\n\n"
            "📍 %(city)s, %(country)s\n"
            "🎨 %(public_title)s — %(owner_name)s\n\n"
            "Spécialisés dans :\n"
            "• Identité visuelle et branding\n"
            "• Supports publicitaires grand format\n"
            "• Solutions digitales et web\n\n"
            "« %(tagline)s »"
        ) % {
            "brand_name": PROFILE.identity.brand_name,
            "city": PROFILE.location.city,
            "country": PROFILE.location.country,
            "public_title": PROFILE.identity.public_title,
            "owner_name": PROFILE.identity.owner_name,
            "tagline": PROFILE.identity.tagline,
        }

    def generate_location(self) -> str:
        """Localisation du studio."""
        return _(
            "📍 **%(city)s, %(country)s**\n\n"
            "Nous travaillons avec des clients de toute l'Afrique de l'Ouest.\n"
            "Les projets se font principalement à distance, "
            "avec possibilité de rendez-vous à Dakar."
        ) % {
            "city": PROFILE.location.city,
            "country": PROFILE.location.country,
        }

    def generate_contact(self) -> str:
        """Coordonnées du studio."""
        return _(
            "**Contactez-nous**\n\n"
            "📱 **WhatsApp** : [%(phone_primary)s]"
            "(https://wa.me/%(whatsapp_primary)s)\n"
            "📱 **WhatsApp secondaire** : [%(phone_secondary)s]"
            "(https://wa.me/%(whatsapp_secondary)s)\n"
            "✉️ **Email** : %(email)s\n"
            "🎨 **Behance** : %(behance)s\n\n"
            "💬 *Envoyez-nous un message sur WhatsApp pour une réponse rapide !*"
        ) % {
            "phone_primary": PROFILE.contacts.phone_primary,
            "whatsapp_primary": PROFILE.contacts.whatsapp_primary.replace("+", ""),
            "phone_secondary": PROFILE.contacts.phone_secondary,
            "whatsapp_secondary": PROFILE.contacts.whatsapp_secondary.replace("+", ""),
            "email": PROFILE.contacts.email,
            "behance": PROFILE.contacts.behance,
        }

    def generate_human_contact(self) -> str:
        """Contact humain."""
        return _(
            " Je vous connecte immédiatement à notre équipe.\n\n"
            "📱 **WhatsApp** : [%(phone)s]"
            "(https://wa.me/%(whatsapp)s)\n\n"
            "💬 *Cliquez sur le lien pour démarrer une conversation !*"
        ) % {
            "phone": PROFILE.contacts.phone_primary,
            "whatsapp": PROFILE.contacts.whatsapp_primary.replace("+", ""),
        }

    def generate_brief(self) -> str:
        """Encourage le formulaire de brief."""
        return _(
            "📋 **Soumettez votre brief**\n\n"
            "Rendez-vous sur [notre formulaire](/brief) pour nous décrire "
            "votre projet. C'est gratuit et sans engagement !\n\n"
            "✨ **En 2 minutes** vous aurez :\n"
            "• Une estimation personnalisée\n"
            "• Un devis sous 24h\n"
            "• Un contact dédié\n\n"
            "Ou continuez ici avec vos questions ! 😊"
        )

    def generate_faq(self, question: Optional[str] = None) -> str:
        """Répond aux questions FAQ."""
        if question:
            for q, a in PROFILE.knowledge.faq:
                if question.lower() in q.lower() or q.lower() in question.lower():
                    return a

        return _(
            "Je peux vous renseigner sur :\n\n"
            "• Nos **services** (logo, affiche, bâche, site web...)\n"
            "• Nos **tarifs** (estimations par type de projet)\n"
            "• Notre **studio** (localisation, équipe)\n"
            "• Comment **soumettre un brief**\n\n"
            "Ou vous pouvez "
            "[nous contacter directement](https://wa.me/%(whatsapp)s)."
        ) % {"whatsapp": PROFILE.contacts.whatsapp_primary}

    def generate_fallback(self) -> str:
        """Réponse par défaut."""
        return self.generate_faq()


# ─────────────────────────────────────────────────────────────────────────────
# Public Chat Service (point d'entrée unique)
# ─────────────────────────────────────────────────────────────────────────────

class PublicChatService:
    """Service de chat public intelligent avec détection d'intention."""

    def __init__(self):
        self.detector = IntentDetector()
        self.responder = ResponseGenerator()

    def process_message(
        self, user_message: str, session_id: Optional[str] = None
    ) -> tuple[str, str]:
        """Traite un message utilisateur et retourne (réponse, session_id).

        Args:
            user_message: Le message de l'utilisateur
            session_id: ID de session optionnel pour la conversation

        Returns:
            Tuple (réponse, session_id)
        """
        # Récupérer ou créer le contexte conversationnel
        ctx = conversation_store.get_or_create(session_id)

        # Ajouter le message utilisateur
        ctx.add_user_message(user_message)

        # Détecter l'intention avec le contexte
        detected = self.detector.detect(user_message, ctx)

        logger.info(
            "Chat intent: %s (service=%s, confidence=%.2f, turn=%d)",
            detected.intent.value,
            detected.service.key if detected.service else None,
            detected.confidence,
            ctx.turn_count,
        )

        # Générer la réponse selon l'intention
        response = self._generate_response(detected, ctx)

        # Mettre à jour le contexte
        self._update_context(ctx, detected)

        # Ajouter la réponse au contexte
        ctx.add_assistant_message(response, detected.intent.value)

        # Sauvegarder le contexte
        conversation_store.get_or_create(ctx.session_id)

        return response, ctx.session_id

    def _generate_response(
        self, detected: DetectedIntent, ctx: ConversationContext
    ) -> str:
        """Génère la réponse selon l'intention détectée."""
        if detected.intent == Intent.GREETING:
            return self.responder.generate_greeting()

        elif detected.intent == Intent.SERVICE_REQUEST:
            # Mettre à jour le service dans le contexte
            if detected.service:
                ctx.set_service(detected.service)
            return self.responder.generate_service_request(
                detected.service, detected.extracted_info
            )

        elif detected.intent == Intent.CLARIFICATION:
            return self._handle_clarification(detected, ctx)

        elif detected.intent == Intent.PRICING:
            # Utiliser le service du contexte si pas dans la détection
            service = detected.service or ctx.entities.service
            return self.responder.generate_pricing(
                service, detected.extracted_info
            )

        elif detected.intent == Intent.SERVICES:
            return self.responder.generate_services_list(detected.service)

        elif detected.intent == Intent.ABOUT_STUDIO:
            return self.responder.generate_about_studio()

        elif detected.intent == Intent.LOCATION:
            return self.responder.generate_location()

        elif detected.intent == Intent.CONTACT:
            return self.responder.generate_contact()

        elif detected.intent == Intent.BRIEF:
            return self.responder.generate_brief()

        elif detected.intent == Intent.HUMAN_CONTACT:
            return self.responder.generate_human_contact()

        elif detected.intent == Intent.FAQ:
            return self.responder.generate_faq()

        else:
            return self.responder.generate_fallback()

    def _handle_clarification(
        self, detected: DetectedIntent, ctx: ConversationContext
    ) -> str:
        """Gère les clarifications dans la conversation."""
        if not detected.extracted_info:
            return _("Pouvez-vous préciser votre demande ?")

        # Fusionner les nouvelles entities avec le contexte
        new_entities = ConversationEntities(
            dimension=detected.extracted_info.get("dimension"),
            quantity=detected.extracted_info.get("quantity"),
            urgency=detected.extracted_info.get("urgency"),
            context=detected.extracted_info.get("context"),
        )
        ctx.update_entities(new_entities)

        # Si on a un service et des infos, proposer une estimation
        if ctx.entities.service:
            # Vérifier si on a assez d'infos pour un devis
            if ctx.entities.dimension or ctx.entities.quantity:
                estimate = pricing_integration.get_estimate(
                    ctx.entities.service, ctx.entities.to_dict()
                )
                return self.responder._format_pricing_response(
                    estimate, ctx.entities.to_dict()
                )
            else:
                # Demander des précisions
                return self.responder._ask_clarification_questions(
                    ctx.entities.service
                )

        return _("Pouvez-vous me dire quel service vous intéresse ?")

    def _update_context(
        self, ctx: ConversationContext, detected: DetectedIntent
    ) -> None:
        """Met à jour le contexte après traitement."""
        # Mettre à jour le dernier intent
        ctx.last_intent = detected.intent.value

        # Si on a un service, le sauvegarder
        if detected.service:
            ctx.last_service_mentioned = detected.service

        # Mettre à jour la phase selon l'intention
        if detected.intent == Intent.PRICING:
            ctx.mark_pricing_ready()
        elif detected.intent == Intent.BRIEF:
            ctx.mark_conversion()
        elif detected.intent == Intent.SERVICE_REQUEST:
            if not detected.extracted_info:
                ctx.mark_clarification_needed([
                    _("dimensions"), _("quantité"), _("délai")
                ])
        elif detected.intent == Intent.CLARIFICATION:
            # Si on a assez d'infos, on peut passer au pricing
            if ctx.entities.service and (
                ctx.entities.dimension or ctx.entities.quantity
            ):
                ctx.mark_pricing_ready()


# ─────────────────────────────────────────────────────────────────────────────
# Instances
# ─────────────────────────────────────────────────────────────────────────────

pricing_integration = PricingIntegration()
public_chat = PublicChatService()
