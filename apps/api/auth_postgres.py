"""Database authority for identity, sessions and staff permissions in sync routes."""
import asyncio
from datetime import datetime, timedelta, timezone
import hmac
import json
from ipaddress import ip_address
import uuid

from sqlalchemy import text

from store import AuditRecord, InMemoryAuthStore, OtpChallengeRecord, SessionRecord, UserRecord, hash_token
from totp import generate_totp_secret


class PostgresAuthStore(InMemoryAuthStore):
    def __init__(self, admin_emails, session_factory):
        super().__init__(admin_emails)
        self.admin_emails = admin_emails
        self.session_factory = session_factory

    def _query(self, sql, **params):
        async def run():
            async with self.session_factory.begin() as db:
                result = await db.execute(text(sql), params)
                return result.mappings().all() if result.returns_rows else []
        return asyncio.run(run())

    def _remember(self, row):
        user = UserRecord(**{key: row[key] for key in UserRecord.__annotations__ if key in row})
        self.users_by_id[user.id] = self.users_by_email[user.email] = user
        self.faculty_sections[user.email] = set(row.get("sections") or [])
        return user

    def upsert_user(self, email, name):
        rows = self._query("""
            INSERT INTO users(email, name, role, section_code)
            SELECT :email, :name, CASE WHEN :admin THEN 'admin'
                ELSE COALESCE((SELECT role FROM role_allowlist WHERE email=:email), 'student') END,
                (SELECT section FROM student_roster WHERE email=:email)
            ON CONFLICT (email) DO UPDATE SET name=excluded.name, role=excluded.role,
                section_code=COALESCE(excluded.section_code, users.section_code), updated_at=now()
                WHERE users.status='active'
            RETURNING CAST(id AS text) AS id, name, email, role, status, section_code AS section,
                totp_secret, totp_enrolled, password_hash, email_verified,
                (SELECT policy_version FROM consent_records c
                    WHERE c.user_id=users.id ORDER BY c.id DESC LIMIT 1) AS consent_version
        """, email=email, name=name, admin=email in self.admin_emails)
        if not rows:
            raise PermissionError("Account is deactivated")
        return self._remember(rows[0])

    def get_user_by_email(self, email):
        normalized = email.strip().lower()
        rows = self._query("""
            SELECT CAST(u.id AS text) AS id, u.name, u.email, u.status, u.section_code AS section,
                u.totp_secret, u.totp_enrolled, u.password_hash, u.email_verified,
                CASE WHEN u.email=ANY(CAST(:admins AS text[])) THEN 'admin'
                    ELSE COALESCE(a.role, 'student') END AS role,
                a.sections,
                (SELECT policy_version FROM consent_records c
                    WHERE c.user_id=u.id ORDER BY c.id DESC LIMIT 1) AS consent_version
            FROM users u LEFT JOIN role_allowlist a ON a.email=u.email
            WHERE u.email=:email
        """, email=normalized, admins=list(self.admin_emails))
        if not rows:
            return None
        return self._remember(rows[0])

    def create_otp(self, email, purpose, code_hash, ttl_seconds=600, now=None):
        current = now or datetime.now(timezone.utc)
        normalized = email.lower()
        otp_id = str(uuid.uuid4())
        expires_at = current + timedelta(seconds=ttl_seconds)
        async def run():
            async with self.session_factory.begin() as db:
                await db.execute(text("""
                    UPDATE email_otps SET consumed_at=:now
                    WHERE email=:email AND purpose=:purpose AND consumed_at IS NULL
                """), {"now": current, "email": normalized, "purpose": purpose})
                await db.execute(text("""
                    INSERT INTO email_otps(id, email, purpose, code_hash, attempts, expires_at)
                    VALUES (CAST(:id AS uuid), :email, :purpose, :code_hash, 0, :expires_at)
                """), {"id": otp_id, "email": normalized, "purpose": purpose, "code_hash": code_hash, "expires_at": expires_at})
        asyncio.run(run())
        return OtpChallengeRecord(otp_id, normalized, purpose, code_hash, expires_at)

    def verify_and_consume_otp(self, email, purpose, code_hash, max_attempts=5, now=None):
        current = now or datetime.now(timezone.utc)
        normalized = email.lower()
        async def run():
            async with self.session_factory.begin() as db:
                rows = (await db.execute(text("""
                    SELECT CAST(id AS text) AS id, code_hash, attempts, expires_at
                    FROM email_otps
                    WHERE email=:email AND purpose=:purpose AND consumed_at IS NULL
                    ORDER BY created_at DESC LIMIT 1
                """), {"email": normalized, "purpose": purpose})).mappings().all()
                if not rows:
                    return False
                row = rows[0]
                if current >= row["expires_at"] or row["attempts"] >= max_attempts:
                    return False
                if not hmac.compare_digest(row["code_hash"], code_hash):
                    await db.execute(text("UPDATE email_otps SET attempts=attempts + 1 WHERE id=CAST(:id AS uuid)"), {"id": row["id"]})
                    return False
                await db.execute(text("UPDATE email_otps SET consumed_at=:now WHERE id=CAST(:id AS uuid)"), {"now": current, "id": row["id"]})
                return True
        return asyncio.run(run())

    def set_user_password(self, email, password_hash, name=None):
        normalized = email.lower()
        existing = self.get_user_by_email(normalized)
        if existing and existing.status != "active":
            raise PermissionError("Account is deactivated")
        resolved_name = name.strip() if name and name.strip() else (existing.name if existing else normalized.split("@", 1)[0])
        rows = self._query("""
            INSERT INTO users(email, name, role, section_code, password_hash, email_verified)
            SELECT CAST(:email AS text), CAST(:name AS text), CASE WHEN CAST(:admin AS boolean) THEN 'admin'
                ELSE COALESCE((SELECT role FROM role_allowlist WHERE email=CAST(:email AS text)), 'student') END,
                (SELECT section FROM student_roster WHERE email=CAST(:email AS text)),
                CAST(:password_hash AS text), true
            ON CONFLICT (email) DO UPDATE SET
                name=COALESCE(NULLIF(CAST(:explicit_name AS text), ''), users.name),
                role=excluded.role,
                section_code=COALESCE(excluded.section_code, users.section_code),
                password_hash=excluded.password_hash,
                email_verified=true,
                updated_at=now()
                WHERE users.status='active'
            RETURNING CAST(id AS text) AS id, name, email, role, status, section_code AS section,
                totp_secret, totp_enrolled, password_hash, email_verified,
                (SELECT policy_version FROM consent_records c
                    WHERE c.user_id=users.id ORDER BY c.id DESC LIMIT 1) AS consent_version
        """, email=normalized, name=resolved_name, explicit_name=(name or "").strip(),
            admin=normalized in self.admin_emails, password_hash=password_hash)
        if not rows:
            raise PermissionError("Account is deactivated")
        return self._remember(rows[0])

    def prepare_totp(self, user):
        row = self._query("""
            UPDATE users SET totp_secret=COALESCE(totp_secret, :secret)
            WHERE id=:uid AND role='admin' AND status='active'
            RETURNING totp_secret, totp_enrolled
        """, uid=user.id, secret=generate_totp_secret())[0]
        user.totp_secret = row["totp_secret"]
        return None if row["totp_enrolled"] else user.totp_secret

    def create_session(self, user_id, ttl_seconds, now=None, totp_verified=False):
        token, session = super().create_session(user_id, ttl_seconds, now, totp_verified=totp_verified)
        self.sessions_by_hash.pop(session.token_hash)
        self._query("""
            INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at,last_seen_at,totp_verified)
            VALUES (:id,:user_id,:token_hash,:csrf_token,:expires_at,:last_seen_at,:totp_verified)
        """, **vars(session))
        return token, session

    def get_session(self, raw_token, idle_timeout_seconds, now=None):
        current = now or datetime.now(timezone.utc)
        rows = self._query("""
            UPDATE sessions s SET last_seen_at=:now
            FROM users u LEFT JOIN role_allowlist a ON a.email=u.email
            WHERE s.token_hash=:key AND s.user_id=u.id AND s.expires_at>:now
                AND s.last_seen_at>=:cutoff AND u.status='active'
            RETURNING CAST(s.id AS text) sid, CAST(u.id AS text) id, u.email, u.name,
                u.status, u.section_code AS section, u.totp_secret, u.totp_enrolled,
                u.password_hash, u.email_verified,
                CASE WHEN u.email=ANY(CAST(:admins AS text[])) THEN 'admin'
                    ELSE COALESCE(a.role,'student') END AS role,
                a.sections, s.token_hash, s.csrf_token, s.expires_at, s.last_seen_at,
                s.totp_verified, (SELECT policy_version FROM consent_records c
                    WHERE c.user_id=u.id ORDER BY c.id DESC LIMIT 1) AS consent_version
        """, now=current, key=hash_token(raw_token), admins=list(self.admin_emails),
            cutoff=current - timedelta(seconds=idle_timeout_seconds))
        if not rows:
            return None
        row = rows[0]
        user = self._remember(row)
        return SessionRecord(row["sid"], user.id, row["token_hash"], row["csrf_token"],
                             row["expires_at"], current, row["totp_verified"]), user

    def confirm_totp(self, token, user):
        return bool(self._query("""
            WITH verified AS (
                UPDATE sessions SET totp_verified=true WHERE token_hash=:key AND user_id=:uid
                RETURNING user_id
            )
            UPDATE users SET totp_enrolled=true WHERE id IN (SELECT user_id FROM verified)
            RETURNING id
        """, uid=user.id, key=hash_token(token)))

    def delete_session(self, raw_token):
        self._query("DELETE FROM sessions WHERE token_hash=:key", key=hash_token(raw_token))

    def delete_user_sessions(self, user_id):
        return len(self._query("DELETE FROM sessions WHERE user_id=:uid RETURNING id", uid=user_id))

    def change_role(self, email, role, sections, actor_id, ip):
        if role is None:
            self._query("DELETE FROM role_allowlist WHERE email=:email", email=email)
            self._query("""
                UPDATE users SET role=CASE WHEN email=ANY(CAST(:admins AS text[])) THEN 'admin' ELSE 'student' END,
                    updated_at=now()
                WHERE email=:email
            """, email=email, admins=list(self.admin_emails))
        else:
            self._query("""
                INSERT INTO role_allowlist(email,role,added_by,sections)
                VALUES (:email,:role,:actor,COALESCE(CAST(:sections AS text[]),'{}'))
                ON CONFLICT (email) DO UPDATE SET role=excluded.role,added_by=excluded.added_by,
                    sections=COALESCE(CAST(:sections AS text[]),role_allowlist.sections)
            """, email=email, role=role, actor=actor_id, sections=sections)
            self._query("""
                UPDATE users SET role=CASE WHEN email=ANY(CAST(:admins AS text[])) THEN 'admin' ELSE :role END,
                    updated_at=now()
                WHERE email=:email
            """, email=email, role=role, admins=list(self.admin_emails))
        super().change_role(email, role, sections, actor_id, ip)

    def roles(self):
        rows = self._query("SELECT email,role FROM role_allowlist")
        self.allowlist = {**{e: "admin" for e in self.admin_emails}, **{r["email"]: r["role"] for r in rows}}
        return self.allowlist

    def import_roster_csv(self, csv_text, actor_id, ip=None):
        staging = InMemoryAuthStore()
        count = staging.import_roster_csv(csv_text, actor_id, ip)
        batch = [{"email": email, **values} for email, values in staging.roster.items()]
        if batch:
            async def write():
                async with self.session_factory.begin() as db:
                    await db.execute(text("""
                        INSERT INTO student_roster(email, usn, name, section, branch, semester)
                        VALUES (:email,:usn,:name,:section,:branch,:semester)
                        ON CONFLICT (email) DO UPDATE SET usn=excluded.usn,name=excluded.name,
                        section=excluded.section,branch=excluded.branch,semester=excluded.semester
                    """), batch)
                    await db.execute(text("UPDATE users SET section_code=:section WHERE email=:email"), batch)
            asyncio.run(write())
        return super().import_roster_csv(csv_text, actor_id, ip)

    def record_audit(self, actor_id, action, target_type, target_id, before_json, after_json, ip=None):
        try:
            ip = str(ip_address(ip)) if ip else None
        except ValueError:
            ip = None
        self._query("""
            INSERT INTO audit_log(actor_id,action,target_type,target_id,before_json,after_json,ip)
            VALUES (:actor,:action,:kind,:target,CAST(:before AS jsonb),CAST(:after AS jsonb),CAST(:ip AS inet))
        """, actor=actor_id, action=action, kind=target_type, target=target_id,
            before=json.dumps(before_json), after=json.dumps(after_json), ip=ip)
        return super().record_audit(actor_id, action, target_type, target_id, before_json, after_json, ip)

    def audit_entries(self):
        return [AuditRecord(**r) for r in self._query("""
            SELECT id,CAST(actor_id AS text) actor_id,action,target_type,target_id,
                   before_json,after_json,host(ip) ip,created_at FROM audit_log ORDER BY id
        """)]

    def save_consent(self, user, policy):
        self._query("INSERT INTO consent_records(user_id,policy_version) VALUES (:uid,:policy)",
                    uid=user.id, policy=policy)
        user.consent_version = policy

    def save_section(self, user, section):
        self._query("UPDATE users SET section_code=:section WHERE id=:uid", uid=user.id, section=section)
        user.section = section

    def deactivate_user(self, user_id, actor_id, ip=None):
        rows = self._query("""
            UPDATE users SET status='deactivated' WHERE id=:uid
            RETURNING CAST(id AS text) id, email, name, role
        """, uid=user_id)
        if not rows:
            return None
        self._remember(rows[0])
        return super().deactivate_user(user_id, actor_id, ip)

    def delete_account(self, user_id, ip=None):
        self._query("""
            WITH removed AS (
                UPDATE users SET status='deactivated', name='Deleted User', totp_secret=NULL,
                    password_hash=NULL, email_verified=false,
                    email=CAST(id AS text)||'@deleted.invalid', section_code=NULL WHERE id=:uid
                RETURNING id
            )
            DELETE FROM consent_records WHERE user_id IN (SELECT id FROM removed)
        """, uid=user_id)
        return super().delete_account(user_id, ip)
