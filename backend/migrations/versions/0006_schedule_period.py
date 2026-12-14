"""Add the schedule formation period."""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'schedule_period',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('start_date', sa.Date(), nullable=True),
        sa.Column('end_date', sa.Date(), nullable=True),
        sa.CheckConstraint('id = 1', name='ck_schedule_period_singleton'),
        sa.CheckConstraint('(start_date IS NULL AND end_date IS NULL) OR '
                           '(start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= end_date)',
                           name='ck_schedule_period_dates'),
    )
    op.execute('INSERT INTO schedule_period (id) VALUES (1)')


def downgrade():
    op.drop_table('schedule_period')
