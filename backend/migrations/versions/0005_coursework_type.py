"""Add coursework as an assessment type."""
from alembic import context, op
import sqlalchemy as sa

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name == 'postgresql':
        with op.get_context().autocommit_block():
            op.execute("ALTER TYPE assessment_type ADD VALUE IF NOT EXISTS 'coursework'")


def downgrade():
    if context.is_offline_mode():
        raise RuntimeError('Downgrade requires checking existing coursework data online')
    if op.get_bind().scalar(sa.text("SELECT COUNT(*) FROM disciplines WHERE assessment_type = 'coursework'")):
        raise RuntimeError('Cannot downgrade while coursework disciplines exist')
