"""Private collaboration activity and public profile follows."""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .dependencies import current_user, database, repository_access
from .domain import Strict
from .entities import Activity, Comment, Follow, Profile, Star, User
from .repository_api import event
from .strategy_api import strategy_access

router = APIRouter(prefix="/api/v1", tags=["collaboration"])


class CommentInput(Strict):
    body: str = Field(min_length=1, max_length=4000)
    strategy_id: str | None = Field(default=None, max_length=36)


@router.get("/users/{user_id}")
def profile(
    user_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> dict:
    target = db.get(User, user_id)
    p = db.get(Profile, user_id)
    if not target or not target.active or not p:
        raise HTTPException(404, "User not found")
    return {
        "id": user_id,
        "username": p.username,
        "bio": p.bio,
        "followers": db.scalar(
            select(func.count()).select_from(Follow).where(Follow.target_id == user_id)
        ),
    }


@router.put("/follows/{target_id}", status_code=204)
def follow(
    target_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> None:
    target = db.get(User, target_id)
    if not target or not target.active:
        raise HTTPException(404, "User not found")
    if target_id == user.id:
        raise HTTPException(422, "Cannot follow yourself")
    if not db.get(Follow, (user.id, target_id)):
        db.add(Follow(user_id=user.id, target_id=target_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()


@router.delete("/follows/{target_id}", status_code=204)
def unfollow(
    target_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> None:
    row = db.get(Follow, (user.id, target_id))
    if row:
        db.delete(row)
        db.commit()


@router.put("/repositories/{repo_id}/star", status_code=204)
def star(repo_id: str, user: User = Depends(current_user), db: Session = Depends(database)) -> None:
    repo = repository_access(db, repo_id, user.id, lock=True)
    if not db.get(Star, (repo_id, user.id)):
        db.add(Star(repository_id=repo_id, user_id=user.id))
        event(db, user, repo, "repository.starred")
        db.commit()


@router.delete("/repositories/{repo_id}/star", status_code=204)
def unstar(
    repo_id: str, user: User = Depends(current_user), db: Session = Depends(database)
) -> None:
    repository_access(db, repo_id, user.id, lock=True)
    row = db.get(Star, (repo_id, user.id))
    if row:
        db.delete(row)
        db.commit()


@router.post("/repositories/{repo_id}/comments", status_code=201)
def comment(
    repo_id: str,
    body: CommentInput,
    user: User = Depends(current_user),
    db: Session = Depends(database),
) -> dict:
    repo = repository_access(db, repo_id, user.id, "COLLABORATOR")
    if body.strategy_id:
        s, _ = strategy_access(db, body.strategy_id, user.id)
        if s.repository_id != repo_id:
            raise HTTPException(404, "Strategy not found in repository")
    row = Comment(
        repository_id=repo_id, strategy_id=body.strategy_id, author_id=user.id, body=body.body
    )
    db.add(row)
    event(db, user, repo, "comment.created")
    db.commit()
    return {
        "id": row.id,
        "body": row.body,
        "author_id": row.author_id,
        "created_at": row.created_at,
    }


@router.get("/repositories/{repo_id}/comments")
def comments(
    repo_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> list:
    repository_access(db, repo_id, user.id)
    return [
        {
            "id": c.id,
            "body": c.body,
            "author_id": c.author_id,
            "strategy_id": c.strategy_id,
            "created_at": c.created_at,
        }
        for c in db.scalars(
            select(Comment)
            .where(Comment.repository_id == repo_id)
            .order_by(Comment.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


@router.get("/repositories/{repo_id}/activity")
def activity(
    repo_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(database),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> dict:
    repository_access(db, repo_id, user.id)
    rows = db.scalars(
        select(Activity)
        .where(Activity.repository_id == repo_id)
        .order_by(Activity.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    counts = db.execute(
        select(Activity.actor_id, func.count())
        .where(Activity.repository_id == repo_id)
        .group_by(Activity.actor_id)
    ).all()
    return {
        "events": [
            {"actor_id": r.actor_id, "kind": r.kind, "created_at": r.created_at} for r in rows
        ],
        "contribution_counts": {actor: count for actor, count in counts},
    }
