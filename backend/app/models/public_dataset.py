import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.database.session import Base

class PublicSource(Base):
    __tablename__ = "public_sources"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    source_url = Column(String(1024), nullable=False)
    license_name = Column(String(255), nullable=False)
    attribution_requirements = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    datasets = relationship("PublicDataset", back_populates="source", cascade="all, delete-orphan")

class PublicDataset(Base):
    __tablename__ = "public_datasets"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    source_id = Column(String(36), ForeignKey("public_sources.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(100), nullable=False)
    region = Column(String(100), nullable=True)
    period = Column(String(100), nullable=True)
    storage_path = Column(String(1024), nullable=False)
    metadata_json = Column(Text, default="{}", nullable=False)
    update_frequency = Column(String(100), default="Tahunan", nullable=False)
    last_updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    publication_status = Column(String(50), default="published", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    source = relationship("PublicSource", back_populates="datasets")
