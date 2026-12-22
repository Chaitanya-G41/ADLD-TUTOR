"""State store for users, sessions, role allow-lists, consent, and audit logs."""
import csv
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import io
import secrets
import uuid


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@dataclass
class UserRecord:
    id: str
    email: str
    name: str
    role: str = "student"
    section: str | None = None
    status: str = "active"
    totp_secret: str | None = None
    consent_version: str | None = None
    totp_enrolled: bool = False
    password_hash: str | None = None
    email_verified: bool = False


@dataclass
class OtpChallengeRecord:
    id: str
    email: str
    purpose: str
    code_hash: str
    expires_at: datetime
    attempts: int = 0
    consumed_at: datetime | None = None


@dataclass
class SessionRecord:
    id: str
    user_id: str
    token_hash: str
    csrf_token: str
    expires_at: datetime
    last_seen_at: datetime
    totp_verified: bool = False


@dataclass
class AuditRecord:
    id: int
    actor_id: str | None
    action: str
    target_type: str
    target_id: str | None
    before_json: dict | None
    after_json: dict | None
    ip: str | None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class InMemoryAuthStore:
    """In-memory store used for fast unit tests and local development without Postgres."""

    def __init__(self, admin_emails: frozenset[str] = frozenset()):
        self.users_by_id: dict[str, UserRecord] = {}
        self.users_by_email: dict[str, UserRecord] = {}
        self.allowlist: dict[str, str] = {email: "admin" for email in admin_emails}
        self.roster: dict[str, dict] = {}
        self.faculty_sections: dict[str, set[str]] = {}
        self.feature_flags: dict[str, bool] = {
            "doubt_hub": True,
            "ai_tutor": True,
            "exam_week_mode": False,
        }
        self.sessions_by_hash: dict[str, SessionRecord] = {}
        self.email_otps: list[OtpChallengeRecord] = []
        self.audit_log: list[AuditRecord] = []
        self._audit_seq = 0

    def roles(self):
        return self.allowlist

    def audit_entries(self):
        return self.audit_log

    def save_consent(self, user, policy):
        user.consent_version = policy

    def save_section(self, user, section):
        user.section = section

    def prepare_totp(self, user):
        from totp import generate_totp_secret
        if user.totp_enrolled:
            return None
        if not user.totp_secret:
            user.totp_secret = generate_totp_secret()
        return user.totp_secret

    def confirm_totp(self, token, user):
        session = self.sessions_by_hash.get(hash_token(token))
        if not session or session.user_id != user.id:
            return False
        session.totp_verified = True
        user.totp_enrolled = True
        return True

    def change_role(self, email, role, sections, actor_id, ip):
        if role is None:
            before = self.allowlist.pop(email, None)
            if email in self.users_by_email:
                self.users_by_email[email].role = "student"
            self.record_audit(actor_id, "allowlist.remove", "role_allowlist", email,
                              {"role": before}, {"role": "student"}, ip)
        else:
            self.set_allowlist_role(email, role, actor_id, ip)
        if role != "faculty":
            self.faculty_sections.pop(email, None)
        elif sections is not None:
            self.faculty_sections[email] = set(sections)

    def resolve_role(self, email: str) -> str:
        return self.allowlist.get(email.lower(), "student")

    def get_user_by_email(self, email: str) -> UserRecord | None:
        return self.users_by_email.get(email.strip().lower())

    def upsert_user(self, email: str, name: str) -> UserRecord:
        normalized = email.lower()
        role = self.resolve_role(normalized)
        roster_entry = self.roster.get(normalized)
        existing = self.users_by_email.get(normalized)
        if existing:
            existing.name = name
            existing.role = role
            if existing.section is None and roster_entry:
                existing.section = roster_entry["section"]
            return existing
        user = UserRecord(
            id=str(uuid.uuid4()),
            email=normalized,
            name=name,
            role=role,
            section=roster_entry["section"] if roster_entry else None,
        )
        self.users_by_id[user.id] = user
        self.users_by_email[normalized] = user
        return user

    def create_otp(
        self,
        email: str,
        purpose: str,
        code_hash: str,
        ttl_seconds: int = 600,
        now: datetime | None = None,
    ) -> OtpChallengeRecord:
        current = now or datetime.now(timezone.utc)
        normalized = email.lower()
        for existing in self.email_otps:
            if existing.email == normalized and existing.purpose == purpose and existing.consumed_at is None:
                existing.consumed_at = current
        record = OtpChallengeRecord(
            id=str(uuid.uuid4()),
            email=normalized,
            purpose=purpose,
            code_hash=code_hash,
            expires_at=current + timedelta(seconds=ttl_seconds),
        )
        self.email_otps.append(record)
        return record

    def verify_and_consume_otp(
        self,
        email: str,
        purpose: str,
        code_hash: str,
        max_attempts: int = 5,
        now: datetime | None = None,
    ) -> bool:
        current = now or datetime.now(timezone.utc)
        normalized = email.lower()
        candidates = [
            otp for otp in self.email_otps
            if otp.email == normalized and otp.purpose == purpose and otp.consumed_at is None
        ]
        if not candidates:
            return False
        latest = candidates[-1]
        if current >= latest.expires_at or latest.attempts >= max_attempts:
            return False
        if not hmac.compare_digest(latest.code_hash, code_hash):
            latest.attempts += 1
            return False
        latest.consumed_at = current
        return True

    def set_user_password(
        self,
        email: str,
        password_hash: str,
        name: str | None = None,
    ) -> UserRecord:
        normalized = email.lower()
        existing = self.users_by_email.get(normalized)
        if existing and existing.status != "active":
            raise PermissionError("Account is deactivated")
        resolved_name = name.strip() if name and name.strip() else (existing.name if existing else normalized.split("@", 1)[0])
        user = self.upsert_user(normalized, resolved_name)
        user.password_hash = password_hash
        user.email_verified = True
        return user

    def import_roster_csv(
        self,
        csv_text: str,
        actor_id: str,
        ip: str | None = None,
    ) -> int:
        reader = csv.DictReader(io.StringIO(csv_text), strict=True)
        fields = {"usn", "name", "email", "section", "branch", "semester"}
        staged = {}
        try:
            if not fields.issubset(reader.fieldnames or []) or len(reader.fieldnames) != len(set(reader.fieldnames)):
                raise ValueError("Missing or duplicate roster columns")
            for row in reader:
                if None in row or any(not (row.get(k) or "").strip() for k in fields):
                    raise ValueError(f"Incomplete row {reader.line_num}")
                email = row["email"].strip().lower()
                if (email in staged or email.count("@") != 1 or email.startswith("@")
                        or not email.endswith("@rvce.edu.in") or any(c.isspace() for c in email)):
                    raise ValueError(f"Invalid or duplicate email at row {reader.line_num}")
                if not row["semester"].strip().isdecimal() or int(row["semester"]) < 1:
                    raise ValueError(f"Invalid semester at row {reader.line_num}")
                staged[email] = {
                    "usn": row["usn"].strip(), "name": row["name"].strip(),
                    "section": row["section"].strip(), "branch": row["branch"].strip(),
                    "semester": int(row["semester"]),
                }
        except csv.Error as exc:
            raise ValueError(f"Malformed CSV at row {reader.line_num}") from exc
        count = len(staged)
        self.roster.update(staged)
        for email, item in staged.items():
            if email in self.users_by_email:
                self.users_by_email[email].section = item["section"]
        self.record_audit(
            actor_id=actor_id,
            action="roster.import",
            target_type="roster",
            target_id=None,
            before_json=None,
            after_json={"imported_count": count},
            ip=ip,
        )
        return count

    def set_feature_flag(
        self,
        key: str,
        enabled: bool,
        actor_id: str,
        ip: str | None = None,
    ) -> dict[str, bool]:
        before = self.feature_flags.get(key)
        self.feature_flags[key] = enabled
        self.record_audit(
            actor_id=actor_id,
            action="feature_flag.set",
            target_type="feature_flag",
            target_id=key,
            before_json={"enabled": before} if before is not None else None,
            after_json={"enabled": enabled},
            ip=ip,
        )
        return self.feature_flags

    def delete_account(self, user_id: str, ip: str | None = None) -> bool:
        user = self.users_by_id.get(user_id)
        if not user:
            return False
        user.status = "deactivated"
        user.name = "Deleted User"
        self.users_by_email.pop(user.email, None)
        self.roster.pop(user.email, None)
        user.email = f"{user.id}@deleted.invalid"
        user.totp_secret = user.section = user.consent_version = user.password_hash = None
        user.email_verified = False
        self.delete_user_sessions(user_id)
        self.record_audit(
            actor_id=user_id,
            action="account.delete",
            target_type="user",
            target_id=user_id,
            before_json={"status": "active"},
            after_json={"status": "deactivated"},
            ip=ip,
        )
        return True

    def create_session(
        self,
        user_id: str,
        ttl_seconds: int,
        now: datetime | None = None,
        totp_verified: bool = False,
    ) -> tuple[str, SessionRecord]:
        current = now or datetime.now(timezone.utc)
        raw_token = secrets.token_urlsafe(32)
        record = SessionRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            token_hash=hash_token(raw_token),
            csrf_token=secrets.token_urlsafe(24),
            expires_at=current + timedelta(seconds=ttl_seconds),
            last_seen_at=current,
            totp_verified=totp_verified,
        )
        self.sessions_by_hash[record.token_hash] = record
        return raw_token, record

    def get_session(
        self,
        raw_token: str,
        idle_timeout_seconds: int,
        now: datetime | None = None,
    ) -> tuple[SessionRecord, UserRecord] | None:
        current = now or datetime.now(timezone.utc)
        token_hash = hash_token(raw_token)
        session = self.sessions_by_hash.get(token_hash)
        if not session:
            return None
        if current >= session.expires_at:
            self.sessions_by_hash.pop(token_hash, None)
            return None
        if (current - session.last_seen_at).total_seconds() > idle_timeout_seconds:
            self.sessions_by_hash.pop(token_hash, None)
            return None
        user = self.users_by_id.get(session.user_id)
        if not user or user.status != "active":
            return None
        session.last_seen_at = current
        return session, user

    def delete_session(self, raw_token: str) -> None:
        self.sessions_by_hash.pop(hash_token(raw_token), None)

    def delete_user_sessions(self, user_id: str) -> int:
        to_delete = [
            key
            for key, sess in self.sessions_by_hash.items()
            if sess.user_id == user_id
        ]
        for key in to_delete:
            del self.sessions_by_hash[key]
        return len(to_delete)

    def set_allowlist_role(
        self,
        email: str,
        role: str,
        actor_id: str | None,
        ip: str | None = None,
    ) -> None:
        normalized = email.lower()
        before = self.allowlist.get(normalized)
        self.allowlist[normalized] = role
        if normalized in self.users_by_email:
            self.users_by_email[normalized].role = role
        self.record_audit(
            actor_id=actor_id,
            action="allowlist.set",
            target_type="role_allowlist",
            target_id=normalized,
            before_json={"role": before} if before else None,
            after_json={"role": role},
            ip=ip,
        )

    def deactivate_user(
        self,
        user_id: str,
        actor_id: str,
        ip: str | None = None,
    ) -> UserRecord | None:
        user = self.users_by_id.get(user_id)
        if not user:
            return None
        before_status = user.status
        user.status = "deactivated"
        self.delete_user_sessions(user_id)
        self.record_audit(
            actor_id=actor_id,
            action="user.deactivate",
            target_type="user",
            target_id=user_id,
            before_json={"status": before_status},
            after_json={"status": "deactivated"},
            ip=ip,
        )
        return user

    def record_audit(
        self,
        actor_id: str | None,
        action: str,
        target_type: str,
        target_id: str | None,
        before_json: dict | None,
        after_json: dict | None,
        ip: str | None = None,
    ) -> AuditRecord:
        self._audit_seq += 1
        entry = AuditRecord(
            id=self._audit_seq,
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            before_json=before_json,
            after_json=after_json,
            ip=ip,
        )
        self.audit_log.append(entry)
        return entry
