"""Shared course documents, scoped by collection and optional owner."""
import asyncio
import json
from sqlalchemy import text


class CourseRecords:
    def __init__(self, factory):
        self.factory = factory
        self.local = {}

    def _execute(self, sql, **values):
        async def run():
            async with self.factory.begin() as session:
                return (await session.execute(text(sql), values)).scalars().all()
        return asyncio.run(run())

    def list(self, collection, owner=""):
        if self.factory:
            return self._execute("""
                SELECT payload FROM course_records WHERE collection=:collection
                AND owner_key=:owner ORDER BY updated_at DESC, record_id
            """, collection=collection, owner=owner)
        return [v for (c, o, _), v in self.local.copy().items() if (c, o) == (collection, owner)]

    def get(self, collection, key, owner=""):
        if self.factory:
            rows = self._execute("""
                SELECT payload FROM course_records WHERE collection=:collection
                AND owner_key=:owner AND record_id=:key
            """, collection=collection, owner=owner, key=key)
            return rows[0] if rows else None
        return self.local.get((collection, owner, key))

    def put(self, collection, item, owner="", *, new_only=False):
        key = item["id"]
        if not isinstance(key, str) or not 1 <= len(key) <= 256:
            raise ValueError("Invalid record key")
        if self.factory:
            conflict = "NOTHING" if new_only else "UPDATE SET payload=excluded.payload, updated_at=now()"
            return bool(self._execute(f"""
                INSERT INTO course_records(collection,owner_key,record_id,payload)
                VALUES (:collection,:owner,:key,CAST(:payload AS jsonb))
                ON CONFLICT (collection,owner_key,record_id) DO {conflict} RETURNING record_id
            """, collection=collection, owner=owner, key=key, payload=json.dumps(item, allow_nan=False)))
        index = collection, owner, key
        if new_only:
            return self.local.setdefault(index, item) is item
        self.local[index] = item
        return True

    def remove(self, collection, key, owner=""):
        if self.factory:
            return bool(self._execute("""
                DELETE FROM course_records WHERE collection=:collection
                AND owner_key=:owner AND record_id=:key RETURNING record_id
            """, collection=collection, owner=owner, key=key))
        return self.local.pop((collection, owner, key), None) is not None
