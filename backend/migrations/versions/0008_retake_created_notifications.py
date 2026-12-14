"""Allow notifications when a retake is created."""
from alembic import context, op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('notifications') as batch:
        batch.drop_constraint('ck_notification_event_type', type_='check')
        batch.alter_column('before', existing_type=sa.JSON(), nullable=True)
        batch.create_check_constraint('ck_notification_event_type',
                                      "event_type IN ('retake_created', 'retake_changed', 'retake_cancelled')")


def downgrade():
    if context.is_offline_mode():
        raise RuntimeError('Downgrade requires checking existing created-retake notifications online')
    if op.get_bind().scalar(sa.text("SELECT COUNT(*) FROM notifications WHERE event_type = 'retake_created'")):
        raise RuntimeError('Cannot downgrade while created-retake notifications exist')
    with op.batch_alter_table('notifications') as batch:
        batch.drop_constraint('ck_notification_event_type', type_='check')
        batch.alter_column('before', existing_type=sa.JSON(), nullable=False)
        batch.create_check_constraint('ck_notification_event_type',
                                      "event_type IN ('retake_changed', 'retake_cancelled')")
