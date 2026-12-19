"""Phase 3: Pre-Lab Passport submissions and faculty readiness tracking."""
from dataclasses import dataclass, field
from datetime import datetime, timezone
import uuid


@dataclass
class PrelabRecord:
    id: str
    user_id: str
    experiment_id: int
    pin_answers: dict[str, str]
    truth_table: list[dict]
    sketch_ref: str | None
    ready: bool
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class LabStore:
    def __init__(self):
        self.prelabs: dict[tuple[str, int], PrelabRecord] = {}

    def submit_prelab(
        self,
        user_id: str,
        experiment_id: int,
        pin_answers: dict[str, str],
        truth_table: list[dict],
        sketch_ref: str | None = None,
    ) -> PrelabRecord:
        if not 1 <= experiment_id <= 12:
            raise ValueError("Experiment ID must be 1–12")
        ready = bool(pin_answers) and bool(truth_table)
        rec = PrelabRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            experiment_id=experiment_id,
            pin_answers=pin_answers,
            truth_table=truth_table,
            sketch_ref=sketch_ref,
            ready=ready,
        )
        self.prelabs[(user_id, experiment_id)] = rec
        return rec

    def submitted_experiments(self, user_id):
        return sorted(e for user, e in self.prelabs if user == user_id)

    def get_student_prelab(self, user_id: str, experiment_id: int) -> PrelabRecord | None:
        return self.prelabs.get((user_id, experiment_id))

    def list_experiment_readiness(self, experiment_id: int) -> list[dict]:
        return [
            {
                "user_id": rec.user_id,
                "experiment_id": rec.experiment_id,
                "ready": rec.ready,
                "submitted_at": rec.created_at.isoformat(),
            }
            for (_, exp_id), rec in self.prelabs.items()
            if exp_id == experiment_id
        ]
