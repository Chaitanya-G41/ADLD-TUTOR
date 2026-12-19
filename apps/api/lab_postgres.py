"""Persist each learner's passport by experiment, using the SQL migration schema."""
import asyncio
import json
from dataclasses import asdict
from sqlalchemy import text
from lab import LabStore, PrelabRecord


class PostgresLabStore:
    def __init__(self, session_factory):
        self.factory = session_factory

    def _query(self, sql, **params):
        async def run():
            async with self.factory.begin() as session:
                return (await session.execute(text(sql), params)).mappings().all()
        return asyncio.run(run())

    def submit_prelab(self, **kwargs):
        row = LabStore().submit_prelab(**kwargs)
        data = asdict(row)
        data["pin_answers"] = json.dumps(row.pin_answers)
        data["truth_table"] = json.dumps(row.truth_table)
        self._query("""
            INSERT INTO prelab_submissions(id,user_id,experiment_id,pin_answers_json,truth_table_json,
                                            sketch_ref,ready,created_at)
            VALUES (:id,:user_id,:experiment_id,CAST(:pin_answers AS jsonb),CAST(:truth_table AS jsonb),
                    :sketch_ref,:ready,:created_at)
            ON CONFLICT (user_id,experiment_id) DO UPDATE SET id=excluded.id,
              pin_answers_json=excluded.pin_answers_json,truth_table_json=excluded.truth_table_json,
              sketch_ref=excluded.sketch_ref,ready=excluded.ready,created_at=excluded.created_at
            RETURNING id
        """, **data)
        return row

    def submitted_experiments(self, user_id):
        return [r.experiment_id for r in self._query("""
            SELECT experiment_id FROM prelab_submissions WHERE user_id=:uid ORDER BY experiment_id
        """, uid=user_id)]

    def get_student_prelab(self, user_id, experiment_id):
        rows = self._query("""
            SELECT CAST(id AS text) id,CAST(user_id AS text) user_id,experiment_id,
                   pin_answers_json pin_answers,truth_table_json truth_table,sketch_ref,ready,created_at
            FROM prelab_submissions WHERE user_id=:uid AND experiment_id=:experiment
        """, uid=user_id, experiment=experiment_id)
        return PrelabRecord(**rows[0]) if rows else None

    def list_experiment_readiness(self, experiment_id):
        return [dict(user_id=str(r.user_id), experiment_id=r.experiment_id,
                     ready=r.ready, submitted_at=r.created_at.isoformat())
                for r in self._query("""
                    SELECT user_id,experiment_id,ready,created_at FROM prelab_submissions
                    WHERE experiment_id=:experiment
                """, experiment=experiment_id)]
