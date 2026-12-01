from __future__ import annotations

import logging
import uuid
from datetime import date, timedelta

from django.utils.translation import gettext as _
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from hadara_ai.agents.engine import AgentEngine
from hadara_ai.agents.routing import ModelRouter
from hadara_ai.api.permissions import AIAdminPermission, AIAuthenticatedPermission
from hadara_ai.api.serializers import (
    AgentRunRequestSerializer,
    AgentRunResponseSerializer,
    DashboardSerializer,
    ExecutionDetailSerializer,
    UsageSummarySerializer,
    CostByModelSerializer,
    CostByAgentSerializer,
)
from hadara_ai.models import AgentDefinition
from hadara_ai.models.trace import AIExecution, ExecutionStatus
from hadara_ai.tools.context import ToolContext, ToolRole
from hadara_ai.tools.registry import ToolRegistry
from hadara_ai.tracing.aggregator import CostCalculator, UsageAggregator
from hadara_ai.tracing.service import ExecutionTraceService

logger = logging.getLogger(__name__)


def _build_tool_registry() -> ToolRegistry:
    """Construit le ToolRegistry avec les outils autorisés."""
    from hadara_ai.tools.context import ToolPermission
    from hadara_ai.tools.implementations import (
        brief_get,
        client_get,
        client_history,
        pricing_calculate,
        brief_analyze,
    )

    registry = ToolRegistry()

    tools = [
        ("brief.get", _("Lecture d'un brief"), ToolPermission.READ, brief_get),
        ("client.get", _("Informations client"), ToolPermission.READ, client_get),
        ("client.history", _("Historique client"), ToolPermission.READ, client_history),
        ("pricing.calculate", _("Calcul tarifaire"), ToolPermission.READ, pricing_calculate),
        ("brief.analyze", _("Analyse IA d'un brief"), ToolPermission.READ, brief_analyze),
    ]

    for name, desc, perm, impl in tools:
        from hadara_ai.tools.registry import ToolDefinition
        registry.register(
            ToolDefinition(name=name, description=desc, permission=perm),
            impl,
        )

    return registry


@api_view(["POST"])
@permission_classes([AIAuthenticatedPermission])
def agent_run(request, pk=None):
    """POST /api/ai/v1/agents/{id}/run

    Exécute un agent avec un message utilisateur.
    """
    serializer = AgentRunRequestSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    data = serializer.validated_data

    # Récupérer l'agent
    try:
        agent = AgentDefinition.objects.get(pk=pk)
    except AgentDefinition.DoesNotExist:
        return Response(
            {"error": _("Agent introuvable: %(pk)s") % {"pk": pk}},
            status=status.HTTP_404_NOT_FOUND,
        )

    if not agent.is_active:
        return Response(
            {"error": _("Agent désactivé: %(slug)s") % {"slug": agent.slug}},
            status=status.HTTP_400_BAD_REQUEST,
        )

    # Construire le contexte
    role = ToolRole.ADMIN if getattr(request, "auth_role", "") == "admin" else ToolRole.VIEWER
    trace_id = data.get("trace_id") or uuid.uuid4()

    context = ToolContext(
        user_id=getattr(request, "client_whatsapp", "admin"),
        role=role,
        trace_id=str(trace_id),
    )

    # Exécuter
    tool_registry = _build_tool_registry()
    engine = AgentEngine(
        tool_registry=tool_registry,
        model_router=ModelRouter(),
    )

    result = engine.execute(agent, data["message"], context)

    # Tracer
    trace_service = ExecutionTraceService()
    ai_exec = trace_service.start_ai_execution(
        trace_id=trace_id,
        agent=agent,
        provider=result.model_used.split("/")[0] if "/" in result.model_used else result.model_used,
        model=result.model_used,
        brief_id=data.get("brief_id", ""),
        client_id=data.get("client_id", ""),
    )
    trace_service.complete_ai_execution(
        ai_exec,
        input_tokens=result.total_input_tokens,
        output_tokens=result.total_output_tokens,
        cost_usd=result.total_cost_usd,
        duration_ms=result.total_duration_ms,
        status=ExecutionStatus.SUCCESS if result.success else ExecutionStatus.ERROR,
        error_message=result.error,
    )

    response_data = {
        "success": result.success,
        "content": result.content,
        "agent_slug": agent.slug,
        "iterations": result.iterations,
        "tool_calls": result.tool_calls,
        "total_input_tokens": result.total_input_tokens,
        "total_output_tokens": result.total_output_tokens,
        "total_cost_usd": result.total_cost_usd,
        "total_duration_ms": result.total_duration_ms,
        "model_used": result.model_used,
        "stopped_reason": result.stopped_reason,
        "error": result.error,
    }

    return Response(response_data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def execution_list(request):
    """GET /api/ai/v1/executions

    Liste des exécutions IA (admin only).
    """
    limit = int(request.query_params.get("limit", 20))
    offset = int(request.query_params.get("offset", 0))

    qs = AIExecution.objects.all().order_by("-created_at")
    total = qs.count()
    executions = qs[offset:offset + limit]

    data = {
        "total": total,
        "offset": offset,
        "limit": limit,
        "results": ExecutionDetailSerializer(executions, many=True).data,
    }

    return Response(data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def execution_detail(request, pk):
    """GET /api/ai/v1/executions/{id}

    Détail d'une exécution IA (admin only).
    """
    try:
        execution = AIExecution.objects.get(pk=pk)
    except AIExecution.DoesNotExist:
        return Response(
            {"error": _("Exécution introuvable")},
            status=status.HTTP_404_NOT_FOUND,
        )

    data = ExecutionDetailSerializer(execution).data
    return Response(data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def usage_summary(request):
    """GET /api/ai/v1/usage

    Résumé d'utilisation (admin only).
    """
    days = int(request.query_params.get("days", 30))
    start_date = date.today() - timedelta(days=days)

    aggregator = UsageAggregator()
    summary = aggregator.get_usage_summary(start_date=start_date)

    return Response(summary, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def dashboard(request):
    """GET /api/ai/v1/dashboard

    Dashboard AI complet (admin only).
    """
    days = int(request.query_params.get("days", 30))
    start_date = date.today() - timedelta(days=days)

    calculator = CostCalculator()
    aggregator = UsageAggregator()

    summary = aggregator.get_usage_summary(start_date=start_date)
    by_model = calculator.cost_by_model(start_date=start_date)
    by_agent = calculator.cost_by_agent(start_date=start_date)

    recent = AIExecution.objects.all().order_by("-created_at")[:10]

    # Convertir by_model en format sérialisé
    by_model_data = []
    for m in by_model:
        by_model_data.append({
            "provider": m["provider"],
            "model": m["model"],
            "total_cost": float(m["total_cost"]),
            "total_calls": m["total_calls"],
            "total_input_tokens": m["total_input_tokens"] or 0,
            "total_output_tokens": m["total_output_tokens"] or 0,
        })

    # Convertir by_agent
    by_agent_data = []
    for a in by_agent:
        by_agent_data.append({
            "agent_slug": a["agent_slug"],
            "total_cost": float(a["total_cost"]),
            "total_calls": a["total_calls"],
            "total_input_tokens": a["total_input_tokens"] or 0,
            "total_output_tokens": a["total_output_tokens"] or 0,
        })

    data = {
        "summary": summary,
        "by_model": by_model_data,
        "by_agent": by_agent_data,
        "recent_executions": ExecutionDetailSerializer(recent, many=True).data,
    }

    return Response(data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def agent_list(request):
    """GET /api/ai/v1/agents

    Liste des agents disponibles (admin only).
    """
    agents = AgentDefinition.objects.all()
    data = [
        {
            "id": a.id,
            "slug": a.slug,
            "name": a.name,
            "description": a.description,
            "is_active": a.is_active,
            "model_primary": a.model_primary.model_id if a.model_primary else "",
            "tools_allowed": a.tools_allowed,
            "max_iterations": a.max_iterations,
        }
        for a in agents
    ]
    return Response(data, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AIAuthenticatedPermission])
def brief_analyze(request, brief_id=None):
    """POST /api/ai/v1/briefs/{brief_id}/analyze

    Analyse un brief avec le Brief Analyst.
    """
    from hadara_ai.agents.brief_analyst_service import BriefAnalystService

    try:
        brief_id_str = str(brief_id)
    except (TypeError, ValueError):
        return Response(
            {"error": _("ID de brief invalide")},
            status=status.HTTP_400_BAD_REQUEST,
        )

    service = BriefAnalystService()
    result = service.analyze(brief_id_str)

    # Vérifier si c'est une erreur
    if result.get("decision_recommandee") == "ACCEPTER SOUS RÉSERVE" and result.get("score_completude") == 50:
        return Response(
            {"error": result.get("raison_decision", _("Analyse indisponible"))},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return Response(result, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def brief_analysis_history(request, brief_id=None):
    """GET /api/ai/v1/briefs/{brief_id}/analyses/

    Historique des analyses IA d'un brief (admin only).
    """
    from hadara_ai.models import BriefAIAnalysis

    analyses = BriefAIAnalysis.objects.filter(brief_id=str(brief_id))[:20]

    data = [
        {
            "id": str(a.id),
            "agent": a.agent,
            "model": a.model,
            "score_completude": a.score_completude,
            "decision_recommandee": a.decision_recommandee,
            "statut_brief": a.statut_brief,
            "niveau_priorite": a.niveau_priorite,
            "risques": a.risques,
            "informations_manquantes": a.informations_manquantes,
            "pricing_prix_min": a.pricing_prix_min,
            "pricing_prix_max": a.pricing_prix_max,
            "client_fidelite": a.client_fidelite,
            "input_tokens": a.input_tokens,
            "output_tokens": a.output_tokens,
            "cost_usd": float(a.cost_usd),
            "duration_ms": a.duration_ms,
            "created_at": a.created_at.isoformat(),
        }
        for a in analyses
    ]

    return Response(data, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AIAuthenticatedPermission])
def brief_pricing_agent(request, brief_id=None):
    """POST /api/ai/v1/briefs/{brief_id}/pricing-agent/

    Explique le prix calculé par le Pricing Engine.
    """
    from hadara_ai.agents.pricing_agent_service import PricingAgentService

    service = PricingAgentService()
    result = service.analyze(str(brief_id))

    if result.get("explication", {}).get("resume", "").endswith(_("indisponible")):
        return Response(
            {"error": result["explication"]["resume"]},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return Response(result, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AIAuthenticatedPermission])
def brief_creative_assistant(request, brief_id=None):
    """POST /api/ai/v1/briefs/{brief_id}/creative-assistant/

    Direction artistique IA pour un brief.
    """
    from hadara_ai.agents.creative_assistant_service import CreativeAssistantService

    service = CreativeAssistantService()
    result = service.analyze(str(brief_id))

    concept = result.get("direction_artistique", {}).get("concept_directeur", "")
    if concept == _("Analyse creative indisponible"):
        return Response(
            {"error": result["direction_artistique"]["ambiance"]},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return Response(result, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAuthenticatedPermission])
def brand_context(request):
    """GET /api/ai/v1/brand-context/

    Retourne le Hadara Design DNA (identité visuelle, principes, interdits).
    """
    from hadara_ai.brand.dna import HADARA_DNA

    return Response(HADARA_DNA, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AIAuthenticatedPermission])
def brief_communicate(request, brief_id=None):
    """POST /api/ai/v1/briefs/{brief_id}/communicate/

    Génère un message client (WhatsApp, email, SMS).
    Body: {"type": "proposition|devis|relance|livraison|acceptation|complet"}
    """
    from hadara_ai.agents.communication_agent_service import CommunicationAgentService

    message_type = request.data.get("type", "proposition")
    analyst_result = request.data.get("analyst_result")
    pricing_result = request.data.get("pricing_result")
    creative_result = request.data.get("creative_result")

    service = CommunicationAgentService()
    result = service.generate(
        str(brief_id),
        message_type=message_type,
        analyst_result=analyst_result,
        pricing_result=pricing_result,
        creative_result=creative_result,
    )

    if result.get("messages", {}).get("whatsapp", "").startswith(_("[Communication indisponible")):
        return Response(
            {"error": result["messages"]["whatsapp"]},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return Response(result, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AIAdminPermission])
def brief_workflow(request, brief_id=None):
    """POST /api/ai/v1/briefs/{brief_id}/workflow/

    Execute la chaine complete: Analyst -> Pricing -> Creative -> Communication.
    Body: {"skip_communication": false}
    """
    from hadara_ai.workflow.orchestrator import WorkflowOrchestrator

    skip_comm = request.data.get("skip_communication", False)
    orchestrator = WorkflowOrchestrator()
    result = orchestrator.run(str(brief_id), skip_communication=skip_comm)

    return Response(result, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def brief_workflow_history(request, brief_id=None):
    """GET /api/ai/v1/briefs/{brief_id}/workflows/

    Historique des workflows IA d'un brief (admin only).
    """
    from hadara_ai.models import AIWorkflowExecution, AIWorkflowStepExecution

    workflows = AIWorkflowExecution.objects.filter(brief_id=str(brief_id))[:10]

    data = []
    for wf in workflows:
        steps = AIWorkflowStepExecution.objects.filter(workflow=wf).order_by("step_order")
        data.append({
            **wf.to_dict(),
            "steps": [s.to_dict() for s in steps],
        })

    return Response(data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def analytics_dashboard(request):
    """GET /api/ai/v1/analytics/dashboard/?days=30"""
    from hadara_ai.analytics.service import AnalyticsService

    days = int(request.query_params.get("days", 30))
    service = AnalyticsService()
    return Response(service.get_dashboard(days), status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def analytics_agents(request):
    """GET /api/ai/v1/analytics/agents/?days=30"""
    from hadara_ai.analytics.service import AnalyticsService

    days = int(request.query_params.get("days", 30))
    service = AnalyticsService()
    return Response(service.get_agent_breakdown(days), status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def analytics_trend(request):
    """GET /api/ai/v1/analytics/trend/?days=30"""
    from hadara_ai.analytics.service import AnalyticsService

    days = int(request.query_params.get("days", 30))
    service = AnalyticsService()
    return Response(service.get_daily_trend(days), status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def analytics_models(request):
    """GET /api/ai/v1/analytics/models/?days=30"""
    from hadara_ai.analytics.service import AnalyticsService

    days = int(request.query_params.get("days", 30))
    service = AnalyticsService()
    return Response(service.get_model_breakdown(days), status=status.HTTP_200_OK)


# ──────────────────────────────────────────────────────────────
# P1.5.2 — Health & Diagnostic Endpoints
# ──────────────────────────────────────────────────────────────

import os
import time


def _check_provider_health() -> dict:
    """Vérifie la santé du provider Groq sans exposer de secrets."""
    from hadara_ai.providers.registry import ProviderRegistry

    registry = ProviderRegistry()
    model_id = "openai/gpt-oss-20b"

    result = {
        "configured": False,
        "provider_active": False,
        "model": model_id,
        "reachable": False,
        "error_category": None,
    }

    # Check API key existence (never log the value)
    api_key = os.environ.get("GROQ_API_KEY")
    result["configured"] = bool(api_key)

    if not result["configured"]:
        result["error_category"] = "NO_API_KEY"
        return result

    # Check provider registry
    provider = registry.get_provider(model_id)
    result["provider_active"] = provider is not None

    if not result["provider_active"]:
        result["error_category"] = "PROVIDER_NOT_ACTIVE"
        return result

    # Test actual connectivity with a minimal request
    import requests

    try:
        resp = requests.get(
            "https://api.groq.com/openai/v1/models",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            timeout=5,
        )
        if resp.status_code == 200:
            result["reachable"] = True
        elif resp.status_code == 401:
            result["error_category"] = "INVALID_API_KEY"
        elif resp.status_code == 403:
            result["error_category"] = "AUTHORIZATION_DENIED"
        elif resp.status_code == 429:
            result["error_category"] = "RATE_LIMITED"
        else:
            result["error_category"] = f"HTTP_{resp.status_code}"
    except requests.exceptions.Timeout:
        result["error_category"] = "TIMEOUT"
    except requests.exceptions.ConnectionError:
        result["error_category"] = "CONNECTION_ERROR"
    except Exception as e:
        result["error_category"] = f"UNKNOWN:{type(e).__name__}"

    return result


@api_view(["GET"])
@permission_classes([AIAdminPermission])
def health_check(request):
    """GET /api/ai/v1/health/

    Diagnostic read-only de l'état du système IA.
    Accessible aux admins uniquement. Ne expose jamais de secrets.
    """
    provider_health = _check_provider_health()

    # Check last execution from trace
    last_execution = None
    try:
        from hadara_ai.models.trace import AIExecution

        last = AIExecution.objects.order_by("-created_at").first()
        if last:
            last_execution = {
                "status": last.status,
                "model": last.model,
                "created_at": last.created_at.isoformat() if last.created_at else None,
            }
    except Exception:
        pass

    overall = "ok" if provider_health["reachable"] else "degraded"

    return Response(
        {
            "status": overall,
            "ai_core": "ok",
            "groq": provider_health,
            "last_execution": last_execution,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AIAdminPermission])
def health_chat_test(request):
    """POST /api/ai/v1/health/chat-test/

    Teste un appel réel minimal au modèle. Admin only.
    Retourne la réponse du modèle ou l'erreur catégorisée.
    """
    from hadara_ai.services.ai_service import get_ai_response

    try:
        start = time.time()
        response = get_ai_response(
            messages=[
                {"role": "system", "content": "Réponds en un seul mot."},
                {"role": "user", "content": "Bonjour"},
            ],
            model="openai/gpt-oss-20b",
            json_mode=False,
            temperature=0.5,
            max_tokens=10,
        )
        elapsed = time.time() - start

        return Response(
            {
                "status": "ok",
                "model": "openai/gpt-oss-20b",
                "response": response.content,
                "latency_ms": round(elapsed * 1000),
            },
            status=status.HTTP_200_OK,
        )
    except ValueError as e:
        # Provider not available
        error_msg = str(e)
        if "non disponible" in error_msg or _("non disponible") in error_msg:
            category = "PROVIDER_NOT_ACTIVE"
        else:
            category = "VALUE_ERROR"
        return Response(
            {"status": "error", "error_category": category, "detail": error_msg},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except Exception as e:
        # Categorize the error
        error_type = type(e).__name__
        if "401" in str(e) or "Unauthorized" in str(e):
            category = "INVALID_API_KEY"
        elif "403" in str(e) or "Forbidden" in str(e):
            category = "AUTHORIZATION_DENIED"
        elif "404" in str(e) or "Not Found" in str(e):
            category = "MODEL_NOT_FOUND"
        elif "429" in str(e) or "Too Many" in str(e):
            category = "RATE_LIMITED"
        elif "timeout" in str(e).lower():
            category = "TIMEOUT"
        elif "Connection" in error_type:
            category = "CONNECTION_ERROR"
        else:
            category = f"UNKNOWN:{error_type}"

        return Response(
            {"status": "error", "error_category": category, "detail": str(e)},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
