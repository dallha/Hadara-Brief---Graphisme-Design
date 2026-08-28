"""
Conversation State — Mémoire conversationnelle pour le chat public.

Ce module gère l'état de la conversation entre les tours de dialogue.
Il permet au chatbot de comprendre les références implicites
(ex: "3 mètres" après une demande de bâche).

Architecture :
    message 1: "Je veux une bâche"
        → intent=SERVICE_REQUEST, service=bache, entities={}
    message 2: "3 mètres"
        → intent=CLARIFICATION, entities={dimension: "3m"}
    message 3: "Et pour 2 exemplaires ?"
        → intent=CLARIFICATION, entities={dimension: "3m", quantity: 2}
    message 4: "Quel est le prix ?"
        → intent=PRICING, service=bache, entities={dimension: "3m", quantity: 2}

Le Pricing Engine reste souverain. La conversation state fournit
les entities au PricingEngine, pas les prix.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional

from hadara_ai.brand.profile import Service


class ConversationPhase(Enum):
    """Phases de la conversation."""
    GREETING = "greeting"
    DISCOVERY = "discovery"
    CLARIFICATION = "clarification"
    PRICING = "pricing"
    CONVERSION = "conversion"
    CLOSED = "closed"


@dataclass
class ConversationEntities:
    """Entités extraites de la conversation."""
    service: Optional[Service] = None
    dimension: Optional[str] = None
    quantity: Optional[int] = None
    urgency: Optional[str] = None
    context: Optional[str] = None
    budget: Optional[str] = None
    style: Optional[str] = None
    colors: list[str] = field(default_factory=list)

    def is_complete_for_pricing(self) -> bool:
        """Vérifie si les entities sont suffisantes pour un devis."""
        return self.service is not None

    def merge(self, new: ConversationEntities) -> ConversationEntities:
        """Fusionne les nouvelles entities avec les existantes."""
        return ConversationEntities(
            service=new.service or self.service,
            dimension=new.dimension or self.dimension,
            quantity=new.quantity or self.quantity,
            urgency=new.urgency or self.urgency,
            context=new.context or self.context,
            budget=new.budget or self.budget,
            style=new.style or self.style,
            colors=new.colors or self.colors,
        )

    def to_dict(self) -> dict:
        """Convertit en dictionnaire pour le contexte."""
        return {
            "service_key": self.service.key if self.service else None,
            "service_name": self.service.name if self.service else None,
            "dimension": self.dimension,
            "quantity": self.quantity,
            "urgency": self.urgency,
            "context": self.context,
            "budget": self.budget,
            "style": self.style,
            "colors": self.colors,
        }


@dataclass
class ConversationMessage:
    """Un message dans la conversation."""
    role: str  # "user" | "assistant"
    content: str
    intent: Optional[str] = None
    entities: Optional[ConversationEntities] = None


@dataclass
class ConversationContext:
    """Contexte complet d'une conversation."""
    session_id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])
    messages: list[ConversationMessage] = field(default_factory=list)
    entities: ConversationEntities = field(default_factory=ConversationEntities)
    phase: ConversationPhase = ConversationPhase.GREETING
    turn_count: int = 0
    last_intent: Optional[str] = None
    last_service_mentioned: Optional[Service] = None
    pending_questions: list[str] = field(default_factory=list)
    answered_questions: list[str] = field(default_factory=list)

    def add_user_message(self, content: str) -> None:
        """Ajoute un message utilisateur."""
        self.messages.append(ConversationMessage(role="user", content=content))
        self.turn_count += 1

    def add_assistant_message(self, content: str, intent: Optional[str] = None) -> None:
        """Ajoute un message assistant."""
        self.messages.append(
            ConversationMessage(role="assistant", content=content, intent=intent)
        )

    def update_entities(self, new_entities: ConversationEntities) -> None:
        """Met à jour les entities en fusionnant avec les existantes."""
        self.entities = self.entities.merge(new_entities)

    def set_service(self, service: Service) -> None:
        """Définit le service de la conversation."""
        self.entities.service = service
        self.last_service_mentioned = service

    def get_context_summary(self) -> str:
        """Retourne un résumé du contexte pour le LLM."""
        if not self.entities.is_complete_for_pricing():
            return ""

        parts = []
        if self.entities.service:
            parts.append(f"Service: {self.entities.service.name}")
        if self.entities.dimension:
            parts.append(f"Dimension: {self.entities.dimension}")
        if self.entities.quantity:
            parts.append(f"Quantité: {self.entities.quantity}")
        if self.entities.urgency:
            parts.append(f"Urgence: {self.entities.urgency}")

        return " | ".join(parts) if parts else ""

    def is_awaiting_clarification(self) -> bool:
        """Vérifie si on attend des précisions."""
        return self.phase == ConversationPhase.CLARIFICATION

    def mark_clarification_needed(self, questions: list[str]) -> None:
        """Marque que des clarifications sont nécessaires."""
        self.phase = ConversationPhase.CLARIFICATION
        self.pending_questions = questions

    def mark_pricing_ready(self) -> None:
        """Marque que la conversation est prête pour un devis."""
        self.phase = ConversationPhase.PRICING

    def mark_conversion(self) -> None:
        """Marque que la conversation est en phase de conversion."""
        self.phase = ConversationPhase.CONVERSION


# ─────────────────────────────────────────────────────────────────────────────
# Conversation Store (en mémoire)
# ─────────────────────────────────────────────────────────────────────────────

class ConversationStore:
    """Stockage des conversations en mémoire.

    En production, on utilisera Redis ou une base de données.
    Pour l'instant, on garde en mémoire avec un TTL simple.
    """

    def __init__(self, max_sessions: int = 1000, ttl_seconds: int = 3600):
        self._sessions: dict[str, ConversationContext] = {}
        self._max_sessions = max_sessions
        self._ttl_seconds = ttl_seconds

    def get_or_create(self, session_id: Optional[str] = None) -> ConversationContext:
        """Récupère ou crée une session de conversation."""
        if session_id and session_id in self._sessions:
            return self._sessions[session_id]

        ctx = ConversationContext(session_id=session_id or str(uuid.uuid4())[:8])

        # Éviction LRU simple
        if len(self._sessions) >= self._max_sessions:
            oldest = next(iter(self._sessions))
            del self._sessions[oldest]

        self._sessions[ctx.session_id] = ctx
        return ctx

    def get(self, session_id: str) -> Optional[ConversationContext]:
        """Récupère une session existante."""
        return self._sessions.get(session_id)

    def delete(self, session_id: str) -> None:
        """Supprime une session."""
        self._sessions.pop(session_id, None)

    def count(self) -> int:
        """Retourne le nombre de sessions actives."""
        return len(self._sessions)


# ─────────────────────────────────────────────────────────────────────────────
# Instance singleton
# ─────────────────────────────────────────────────────────────────────────────

conversation_store = ConversationStore()
