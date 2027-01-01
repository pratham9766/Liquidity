"""Private repository, membership, and invitation API."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .dependencies import current_user, database, repository_access
from .domain import Strict
from .entities import Activity, Invitation, Member, Repository, User
from .security import utcnow

router = APIRouter(prefix="/api/v1", tags=["repositories"])
Role = Literal["COLLABORATOR", "VIEWER"]


class RepositoryInput(Strict):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)


class InviteInput(Strict):
    user_id: str = Field(min_length=1, max_length=36)
    role: Role


def event(db: Session, user: User, repo: Repository, kind: str) -> None:
    db.add(Activity(actor_id=user.id, repository_id=repo.id, kind=kind))


def repo_data(repo: Repository) -> dict:
    return {
        "id": repo.id,
        "owner_id": repo.owner_id,
        "name": repo.name,
        "description": repo.description,
        "visibility": repo.visibility,
        "created_at": repo.created_at,
        "updated_at": repo.updated_at,
    }


@router.post("/repositories", status_code=201)
def create_repository(
    body: RepositoryInput, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    repo = Repository(owner_id=user.id, **body.model_dump())
    db.add(repo)
    db.flush()
    event(db, user, repo, "repository.created")
    db.commit()
    return repo_data(repo)


@router.get("/repositories")
def list_repositories(
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    member_ids = select(Member.repository_id).where(Member.user_id == user.id)
    repos = db.scalars(
        select(Repository)
        .where(
            Repository.deleted_at.is_(None),
            or_(Repository.owner_id == user.id, Repository.id.in_(member_ids)),
        )
        .order_by(Repository.created_at.desc(), Repository.id)
        .offset(offset)
        .limit(limit)
    )
    return [repo_data(repo) for repo in repos]


@router.get("/repositories/{repo_id}")
def get_repository(
    repo_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    return repo_data(repository_access(db, repo_id, user.id))


@router.put("/repositories/{repo_id}")
def update_repository(
    repo_id: str,
    body: RepositoryInput,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    repo = repository_access(db, repo_id, user.id, "OWNER", lock=True)
    repo.name, repo.description, repo.updated_at = body.name, body.description, utcnow()
    event(db, user, repo, "repository.updated")
    db.commit()
    return repo_data(repo)


@router.delete("/repositories/{repo_id}", status_code=204)
def delete_repository(
    repo_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> None:
    repo = repository_access(db, repo_id, user.id, "OWNER", lock=True)
    repo.deleted_at = utcnow()
    event(db, user, repo, "repository.archived")
    db.commit()


@router.post("/repositories/{repo_id}/invitations", status_code=201)
def invite(
    repo_id: str,
    body: InviteInput,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    repo = repository_access(db, repo_id, user.id, "OWNER", lock=True)
    target = db.get(User, body.user_id)
    if not target or not target.active:
        raise HTTPException(404, "User not found")
    membership = db.get(Member, (repo.id, target.id))
    if target.id == repo.owner_id or membership is not None:
        raise HTTPException(409, "User is already a member")
    existing = db.scalar(
        select(Invitation).where(
            Invitation.repository_id == repo.id, Invitation.user_id == target.id
        )
    )
    if existing and existing.status == "PENDING":
        raise HTTPException(409, "Invitation already pending")
    if existing:
        existing.status, existing.role, existing.created_at = "PENDING", body.role, utcnow()
        invitation = existing
    else:
        invitation = Invitation(repository_id=repo.id, user_id=target.id, role=body.role)
        db.add(invitation)
    db.flush()
    event(db, user, repo, "invitation.created")
    db.commit()
    return {"id": invitation.id, "status": invitation.status}


@router.get("/invitations")
def my_invitations(
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    rows = db.scalars(
        select(Invitation)
        .join(Repository, Repository.id == Invitation.repository_id)
        .where(Invitation.user_id == user.id, Repository.deleted_at.is_(None))
        .order_by(Invitation.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    return [
        {"id": i.id, "repository_id": i.repository_id, "role": i.role, "status": i.status}
        for i in rows
    ]


@router.post("/invitations/{invitation_id}/{action}")
def respond_invitation(
    invitation_id: str,
    action: Literal["accept", "reject", "revoke"],
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    invitation = db.get(Invitation, invitation_id)
    if not invitation:
        raise HTTPException(404, "Invitation not found")
    repo = (
        repository_access(db, invitation.repository_id, user.id, "OWNER", lock=True)
        if action == "revoke"
        else None
    )
    if action != "revoke":
        if invitation.user_id != user.id:
            raise HTTPException(404, "Invitation not found")
        repo = db.scalar(
            select(Repository)
            .where(Repository.id == invitation.repository_id, Repository.deleted_at.is_(None))
            .with_for_update()
        )
    db.refresh(invitation)
    if not repo or invitation.status != "PENDING":
        raise HTTPException(409, "Invitation is no longer pending")
    invitation.status = {"accept": "ACCEPTED", "reject": "REJECTED", "revoke": "REVOKED"}[action]
    if action == "accept":
        if not db.get(Member, (repo.id, user.id)):
            db.add(Member(repository_id=repo.id, user_id=user.id, role=invitation.role))
    event(db, user, repo, "invitation." + invitation.status.lower())
    db.commit()
    return {"id": invitation.id, "status": invitation.status}


@router.get("/repositories/{repo_id}/members")
def members(
    repo_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> list:
    repo = repository_access(db, repo_id, user.id)
    rows = db.scalars(select(Member).where(Member.repository_id == repo.id))
    return [{"user_id": repo.owner_id, "role": "OWNER"}] + [
        {"user_id": m.user_id, "role": m.role} for m in rows
    ]


@router.delete("/repositories/{repo_id}/members/{member_id}", status_code=204)
def remove_member(
    repo_id: str,
    member_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> None:
    repo = repository_access(db, repo_id, user.id, "OWNER", lock=True)
    member = db.get(Member, (repo.id, member_id))
    if not member:
        raise HTTPException(404, "Member not found")
    db.delete(member)
    event(db, user, repo, "member.removed")
    db.commit()
