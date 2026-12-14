"""Add an optional course link to disciplines."""
from alembic import op
import sqlalchemy as sa

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('disciplines', sa.Column('sdo_url', sa.String(2048), nullable=True))


def downgrade():
    op.drop_column('disciplines', 'sdo_url')
