from dataclasses import dataclass
from fastapi import Depends, Header, HTTPException

@dataclass(frozen=True)
class Principal:
    user_id: str
    email: str
    role: str

def current_principal(x_user_id: str | None = Header(default=None), x_user_email: str | None = Header(default=None), x_user_role: str | None = Header(default=None)) -> Principal:
    """Development adapter: production must replace this with verified Google session cookies.

    The role is deliberately ignored from the client header; a real session lookup supplies it.
    """
    if not x_user_id or not x_user_email:
        raise HTTPException(status_code=401, detail='Sign-in required')
    return Principal(x_user_id, x_user_email, 'student')

def require_roles(*roles: str):
    def dependency(principal: Principal = Depends(current_principal)):
        if principal.role not in roles:
            raise HTTPException(status_code=403, detail='Insufficient role')
        return principal
    return dependency
