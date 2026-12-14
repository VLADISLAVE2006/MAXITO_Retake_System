"""Add student notifications for retake changes."""
from alembic import op
import sqlalchemy as sa

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'notifications',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('retake_id', sa.Integer(), sa.ForeignKey('day_retakes.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('event_type', sa.String(32), nullable=False),
        sa.Column('before', sa.JSON(), nullable=False),
        sa.Column('after', sa.JSON(), nullable=True),
        sa.Column('is_read', sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("event_type IN ('retake_changed', 'retake_cancelled')", name='ck_notification_event_type'),
    )
    op.create_index('ix_notification_user_created', 'notifications', ['user_id', 'created_at', 'id'])


def downgrade():
    op.drop_index('ix_notification_user_created', table_name='notifications')
    op.drop_table('notifications')
