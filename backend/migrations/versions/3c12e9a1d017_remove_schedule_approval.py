"""Remove schedule approval workflow."""
from alembic import op
import sqlalchemy as sa

revision = '3c12e9a1d017'
down_revision = '6d9ee9e1913a'
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name == 'sqlite':
        naming = {'ck': 'ck_%(table_name)s_%(column_0_name)s'}
        checks = sa.inspect(op.get_bind()).get_check_constraints('retake_schedules')
        check_name = next((check['name'] for check in checks if check['name']), None) or 'ck_retake_schedules_'
        with op.batch_alter_table('retake_schedules', naming_convention=naming) as batch:
            batch.drop_constraint(check_name, type_='check')
            batch.drop_column('approved_by')
            batch.drop_column('approved_at')
            batch.drop_column('submitted_at')
            batch.drop_column('status')
    else:
        op.drop_constraint('retake_schedules_status_check', 'retake_schedules', type_='check')
        op.drop_column('retake_schedules', 'approved_by')
        op.drop_column('retake_schedules', 'approved_at')
        op.drop_column('retake_schedules', 'submitted_at')
        op.drop_column('retake_schedules', 'status')


def downgrade():
    with op.batch_alter_table('retake_schedules') as batch:
        batch.add_column(sa.Column('status', sa.String(30), nullable=False, server_default='draft'))
        batch.add_column(sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column('approved_by', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_retake_schedules_approved_by', 'academic_department_data', ['approved_by'], ['id'])
        batch.create_check_constraint('ck_retake_schedules_status', "status IN ('draft', 'pending_approval', 'approved')")
