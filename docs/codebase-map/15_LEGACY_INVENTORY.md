# 15 — Legacy AI Code Inventory (Phase 2)

**Date** : 2026-08-28
**Status** : Audit complete — ready for consolidation

---

## Executive Summary

| Category | Count | Action |
|----------|-------|--------|
| Dead endpoints | 1 | Remove |
| Deprecated shims | 1 file | Remove |
| Dead models | 1 | Remove |
| Direct SDK imports (bypass abstraction) | 1 file | Remove |
| Active legacy consumers | 2 | Migrate then remove shim |

---

## 1. DEAD CODE (Safe to Remove)

### `ai_analyze_brief` endpoint
- **File**: `backend/api/views.py:295-379`
- **URL**: `POST /api/ai-analyze/<str:pk>/`
- **Why dead**: No frontend consumer. Frontend uses `/api/ai/v1/briefs/<id>/analyze/` instead.
- **Risk**: Directly calls `google.genai` SDK, bypassing provider abstraction.
- **Action**: Remove view + URL route + top-level Gemini imports (lines 10-11).

### `ToolUsageLog` model
- **File**: `backend/api/models.py:530-542`
- **Admin**: `backend/api/admin.py:895-896`
- **Why dead**: No runtime code ever calls `ToolUsageLog.objects.create()`. Only seed migration writes to it.
- **Action**: Remove model, admin registration, migration seed data reference.

### Direct Gemini import in `api/views.py`
- **File**: `backend/api/views.py:10-11`
- **Code**: `from google import genai` / `from google.genai import types`
- **Why dead**: Only used by the dead `ai_analyze_brief` function.
- **Action**: Remove with the function.

---

## 2. DEPRECATED SHIMS (Remove After Migration)

### `api/ai_utils.py`
- **File**: `backend/api/ai_utils.py` (16 lines)
- **Status**: Explicitly marked `DEPRECATED` in docstring.
- **Re-exports**: `chat_with_assistant`, `correct_ocr_text`, `analyze_brief_with_ai`
- **Consumers**:
  - `api/views.py:273` → `chat_with_assistant` (used by `chat_api_view`)
  - `api/views.py:288` → `correct_ocr_text` (used by `ocr_correct_api_view`)
- **Action**: Update `api/views.py` to import directly from `hadara_ai.services.compatibility`, then delete `ai_utils.py`.

---

## 3. ACTIVE LEGACY CONSUMERS (Migration Required)

### `/api/chat/` (Public Chatbot)
- **View**: `api/views.py:chat_api_view`
- **Frontend**: `AIChatWidget.tsx:41`
- **Flow**: `chat_api_view` → `ai_utils.chat_with_assistant` → `compatibility.chat` → `public_chat` + `ai_service`
- **Action**: Keep endpoint, update import to bypass `ai_utils.py`.

### `/api/ocr-correct/` (OCR Correction)
- **View**: `api/views.py:ocr_correct_api_view`
- **Frontend**: `OCRTool.tsx:102`
- **Flow**: `ocr_correct_api_view` → `ai_utils.correct_ocr_text` → `compatibility.correct_ocr` → `ai_service`
- **Action**: Keep endpoint, update import to bypass `ai_utils.py`.

---

## 4. ADMIN CONSUMERS (Keep As-Is)

### `analyze_brief_view` (Admin Button)
- **File**: `backend/api/admin.py:214-250`
- **Flow**: `pricing_engine.calculate()` + `ai_service.analyze_brief_with_ai()`
- **Status**: Uses core services directly. No migration needed.

### `generate_ai_analysis` (Admin Bulk Action)
- **File**: `backend/api/admin.py:755-769`
- **Flow**: Same as above.
- **Status**: Uses core services directly. No migration needed.

---

## 5. DEPENDENCY FLOW

```
BEFORE (Current):
  Frontend → /api/chat/ → api/views.py → api/ai_utils.py (SHIM) → compatibility.py → ai_service.py
  Frontend → /api/ocr-correct/ → api/views.py → api/ai_utils.py (SHIM) → compatibility.py → ai_service.py
  DEAD: /api/ai-analyze/<pk>/ → api/views.py → google.genai SDK (DIRECT)

AFTER (Target):
  Frontend → /api/chat/ → api/views.py → compatibility.py → ai_service.py
  Frontend → /api/ocr-correct/ → api/views.py → compatibility.py → ai_service.py
  REMOVED: /api/ai-analyze/<pk>/, api/ai_utils.py, ToolUsageLog
```

---

## 6. EXECUTION ORDER

1. ✅ Remove `ai_analyze_brief` view + URL + Gemini imports
2. ✅ Remove `ToolUsageLog` model + admin
3. ✅ Update `api/views.py` imports to bypass `ai_utils.py`
4. ✅ Delete `api/ai_utils.py`
5. ✅ Run tests
6. ✅ Commit
