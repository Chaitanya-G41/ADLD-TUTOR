"""Retrieval-only tutor with durable messages, feedback and kill switch."""
from dataclasses import asdict
from datetime import datetime
from course_records import CourseRecords
from tutor import TutorMessageRecord, TutorStore


class PostgresTutorStore:
    def __init__(self, session_factory):
        self.records = CourseRecords(session_factory)

    @property
    def kill_switch_enabled(self):
        row = self.records.get("settings", "tutor_switch")
        return bool(row and row["enabled"])

    @kill_switch_enabled.setter
    def kill_switch_enabled(self, enabled):
        self.records.put("settings", {"id": "tutor_switch", "enabled": enabled})

    @staticmethod
    def _message(row):
        return TutorMessageRecord(**{**row, "created_at": datetime.fromisoformat(row["created_at"])})

    @property
    def messages(self):
        return {row["id"]: self._message(row) for row in self.records.list("tutor_history")}

    def _save(self, message):
        self.records.put("tutor_history", {**asdict(message), "created_at": message.created_at.isoformat()})

    def ask(self, **kwargs):
        # No outbound model requests. Only pinned verified answers and explicitly approved records.
        rules = TutorStore()
        for row in self.records.list("approved_passages"):
            if row["topic"] == kwargs["topic"] and row.get("approved"):
                rules.add_chunk(row["topic"], row["source"], row["text"])
        result = rules.ask(**kwargs)
        self._save(rules.messages[result["message_id"]])
        return result

    def record_feedback(self, message_id, user_id, rating, reason=None):
        row = self.records.get("tutor_history", message_id)
        if not row or row["user_id"] != user_id:
            raise KeyError("Message not found")
        rules = TutorStore()
        rules.messages[message_id] = self._message(row)
        message = rules.record_feedback(message_id, user_id, rating, reason)
        self._save(message)
        return message
