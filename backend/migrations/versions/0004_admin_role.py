"""Add the administrator role."""
from alembic import op

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name == 'postgresql':
        with op.get_context().autocommit_block():
            op.execute("ALTER TYPE role_code ADD VALUE IF NOT EXISTS 'admin'")
    op.execute("INSERT INTO roles (code, name) SELECT 'admin', 'Администратор' WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'admin')")


def downgrade():
    op.execute("DELETE FROM roles WHERE code = 'admin'")
