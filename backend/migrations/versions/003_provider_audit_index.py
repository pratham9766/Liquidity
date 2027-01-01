"""Index provider request audit lookups."""

from alembic import op

revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_activity_kind_created", "activity_events", ["kind", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_activity_kind_created", table_name="activity_events")
