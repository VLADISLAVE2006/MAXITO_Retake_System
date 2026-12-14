import os
os.environ.setdefault('DATABASE_URL', 'sqlite://')
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex
from app.core.database import Base
from app.models import Registration


def test_metadata():
    assert len(Base.metadata.tables) == 15


def test_active_index():
    index = next(i for i in Registration.__table__.indexes if i.name == 'uq_active_registration')
    sql = str(CreateIndex(index).compile(dialect=postgresql.dialect()))
    assert 'CREATE UNIQUE INDEX' in sql
    assert "WHERE status = 'active'" in sql
