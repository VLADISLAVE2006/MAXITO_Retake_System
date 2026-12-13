"""Initial roles and standard lesson times."""
from datetime import time
from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade():
    roles = sa.table('roles', sa.column('code', sa.Enum('student', 'teacher', name='role_code')), sa.column('name', sa.String))
    op.bulk_insert(roles, [{'code': 'student', 'name': 'Студент'},
                           {'code': 'teacher', 'name': 'Преподаватель'}])
    slots = sa.table('time_slots', sa.column('para_number', sa.Integer),
                     sa.column('start_time', sa.Time), sa.column('end_time', sa.Time))
    times = [('09:00', '10:30'), ('10:40', '12:10'), ('12:40', '14:10'),
             ('14:20', '15:50'), ('16:20', '17:50'), ('18:00', '19:30'), ('19:40', '21:10')]
    op.bulk_insert(slots, [{'para_number': n, 'start_time': time.fromisoformat(start),
                            'end_time': time.fromisoformat(end)}
                           for n, (start, end) in enumerate(times, 1)])


def downgrade():
    op.execute("DELETE FROM time_slots WHERE para_number BETWEEN 1 AND 7")
    op.execute("DELETE FROM roles WHERE code IN ('student', 'teacher')")
