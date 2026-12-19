"""Phase 3: AI Tutor with retrieval, guardrails, daily quotas, kill switch, and retrieval-only fallback."""
from dataclasses import dataclass, field
from datetime import datetime, timezone
import re
from typing import Callable
import uuid

from doubts import DoubtHubStore
from practice import PracticeStore

DEFAULT_STUDENT_DAILY_LIMIT = 10
DEFAULT_GLOBAL_DAILY_BUDGET = 1000
AI_NOTICE_TEXT = "AI-generated · can make mistakes · please double-check."


@dataclass
class KnowledgeChunk:
    id: str
    topic: str
    source: str
    text: str


@dataclass
class TutorMessageRecord:
    id: str
    user_id: str
    topic: str
    question_id: str | None
    prompt: str
    reply: str
    mode: str  # "llm" or "retrieval_only"
    confidence: float
    sources: list[dict]
    ai_generated: bool
    escalate_to_doubt_hub: bool
    feedback: str | None = None
    feedback_reason: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class TutorStore:
    """Provider-agnostic AI Tutor with deterministic guardrails and retrieval-only fallback."""

    def __init__(
        self,
        student_daily_limit: int = DEFAULT_STUDENT_DAILY_LIMIT,
        global_daily_budget: int = DEFAULT_GLOBAL_DAILY_BUDGET,
        llm_provider: Callable[[dict], str] | None = None,
        session_factory=None,
    ):
        self.student_daily_limit = student_daily_limit
        self.global_daily_budget = global_daily_budget
        self.llm_provider = llm_provider
        self.kill_switch_enabled = False
        self.chunks: list[KnowledgeChunk] = []
        self.messages: dict[str, TutorMessageRecord] = {}
        self.session_factory = session_factory

    def add_chunk(self, topic: str, source: str, text: str) -> KnowledgeChunk:
        chunk = KnowledgeChunk(id=str(uuid.uuid4()), topic=topic, source=source, text=text)
        self.chunks.append(chunk)
        return chunk

    def _retrieve_pgvector_sync(
        self,
        query: str,
        topic: str | None,
        doubt_store: DoubtHubStore,
        top_k: int,
    ) -> tuple[list[dict], float] | None:
        """pgvector similarity search over knowledge_chunks (DB), run sync.

        Returns None when no DB session factory or pgvector is available so the
        caller falls back to in-memory token matching.
        """
        if self.session_factory is None:
            return None
        try:
            from rag import embed, search_knowledge_chunks
        except ImportError:
            return None
        import asyncio

        try:
            rows = asyncio.run(search_knowledge_chunks(self.session_factory, query, top_k=top_k))
        except RuntimeError:
            # Already inside a running event loop (e.g. async caller); skip DB.
            return None
        except Exception:
            return None
        if not rows:
            return None
        passages = [
            {
                "source": r["source"],
                "topic": r["topic"],
                "text": r["text"],
                "similarity": r["similarity"],
            }
            for r in rows
        ]
        best_confidence = round(max(r["similarity"] for r in rows), 2)
        return passages, best_confidence

    def retrieve(
        self,
        query: str,
        topic: str,
        doubt_store: DoubtHubStore,
        top_k: int = 3,
    ) -> tuple[list[dict], float]:
        tokens = {t for t in re.findall(r"[a-z0-9]+", query.lower()) if len(t) > 2}
        candidates: list[dict] = [
            {"source": c.source, "topic": c.topic, "text": c.text}
            for c in self.chunks if c.topic == topic
        ] + doubt_store.verified_faq_passages(topic)

        # pgvector-backed retrieval when a DB session factory is configured.
        pg_result = self._retrieve_pgvector_sync(query, topic, doubt_store, top_k)
        if pg_result is not None:
            return pg_result

        if not tokens or not candidates:
            return [], 0.0

        scored = []
        for item in candidates:
            haystack = set(re.findall(r"[a-z0-9]+", item["text"].lower()))
            overlap = len(tokens & haystack)
            if overlap == 0:
                continue
            topic_bonus = 1.5 if item["topic"] == topic else 1.0
            score = (overlap / len(tokens)) * topic_bonus
            scored.append((min(1.0, score), item))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        if not scored:
            return [], 0.0
        best_confidence = round(scored[0][0], 2)
        return [item for _, item in scored[:top_k]], best_confidence

    def ask(
        self,
        user_id: str,
        topic: str,
        prompt: str,
        doubt_store: DoubtHubStore,
        practice_store: PracticeStore,
        question_id: str | None = None,
        hint_level: int = 1,
    ) -> dict:
        passages, confidence = self.retrieve(prompt, topic, doubt_store)

        today = datetime.now(timezone.utc).date()
        student_today = sum(
            1
            for m in self.messages.values()
            if m.user_id == user_id and m.mode == "llm" and m.created_at.date() == today
        )
        global_today = sum(
            1 for m in self.messages.values() if m.mode == "llm" and m.created_at.date() == today
        )

        # Retrieval-only fallback when kill switch is on, quota is hit, or no LLM is configured
        use_retrieval_only = (
            self.kill_switch_enabled
            or student_today >= self.student_daily_limit
            or global_today >= self.global_daily_budget
            or self.llm_provider is None
        )

        escalate = False
        ai_generated = False
        mode = "retrieval_only"

        if confidence < 0.25:
            escalate = True
            reply = (
                "I am not sure about this from the verified course material. "
                "Please take this to Doubt Hub with your attempt so faculty or seniors can help."
            )
        elif use_retrieval_only:
            snippets = "\n".join(f"- [{p['source']}] {p['text']}" for p in passages)
            reply = f"Retrieval-only mode (relevant course passages):\n{snippets}"
        else:
            # Build strictly non-personal context; student text is untrusted data
            expected_answer = None
            if question_id and question_id in practice_store.questions:
                expected_answer = practice_store.questions[question_id].expected

            context = {
                "topic": topic,
                "hint_level": hint_level,
                "passages": passages,
                "untrusted_student_prompt": prompt,
                "reveal_final_answer": hint_level >= 4,
            }
            try:
                raw_reply = self.llm_provider(context)
                # Guardrail: never leak expected answer before hint level 4
                if (
                    hint_level < 4
                    and isinstance(expected_answer, str)
                    and expected_answer
                    and expected_answer in raw_reply
                ):
                    raw_reply = raw_reply.replace(expected_answer, "[redacted until Level 4]")
                reply = raw_reply
                mode = "llm"
                ai_generated = True
            except Exception:
                snippets = "\n".join(f"- [{p['source']}] {p['text']}" for p in passages)
                reply = f"AI tutor temporarily unavailable. Relevant passages:\n{snippets}"

        if hint_level < 4 and question_id and question_id in practice_store.questions:
            answer = practice_store.questions[question_id].expected
            for value in answer if isinstance(answer, list) else [answer]:
                if value:
                    pattern = re.compile(re.escape(value), re.IGNORECASE)
                    reply = pattern.sub("[redacted until Level 4]", reply)
                    passages = [{**p, "text": pattern.sub("[redacted until Level 4]", p["text"])}
                                for p in passages]

        record = TutorMessageRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            topic=topic,
            question_id=question_id,
            prompt=prompt,
            reply=reply,
            mode=mode,
            confidence=confidence,
            sources=passages,
            ai_generated=ai_generated,
            escalate_to_doubt_hub=escalate,
        )
        self.messages[record.id] = record
        return {
            "message_id": record.id,
            "mode": record.mode,
            "reply": record.reply,
            "confidence": record.confidence,
            "sources": record.sources,
            "ai_generated": record.ai_generated,
            "ai_notice": AI_NOTICE_TEXT if record.ai_generated else None,
            "escalate_to_doubt_hub": record.escalate_to_doubt_hub,
        }

    def record_feedback(
        self,
        message_id: str,
        user_id: str,
        rating: str,
        reason: str | None = None,
    ) -> TutorMessageRecord:
        msg = self.messages.get(message_id)
        if not msg or msg.user_id != user_id:
            raise KeyError("Tutor message not found")
        if rating not in ("up", "down"):
            raise ValueError("Rating must be up or down")
        msg.feedback = rating
        msg.feedback_reason = reason
        return msg

    def flagged_for_review(self) -> list[dict]:
        return [
            {
                "message_id": m.id,
                "topic": m.topic,
                "prompt": m.prompt,
                "reply": m.reply,
                "reason": m.feedback_reason,
            }
            for m in self.messages.values()
            if m.feedback == "down"
        ]
