import uuid
from datetime import datetime, timezone
import enum
from sqlalchemy import Column, String, DateTime, ForeignKey, Text, Enum as SQLEnum, Integer
from sqlalchemy.orm import relationship
from app.database.session import Base

class PublicationVisibility(str, enum.Enum):
    PRIVATE = "private"
    UNLISTED = "unlisted"
    PUBLIC = "public"

class GalleryCategory(Base):
    __tablename__ = "gallery_categories"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(100), unique=True, nullable=False)
    description = Column(Text, nullable=True)

    publications = relationship("DashboardPublication", back_populates="category")

class DashboardPublication(Base):
    __tablename__ = "dashboard_publications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dashboard_id = Column(String(36), ForeignKey("dashboards.id", ondelete="CASCADE"), nullable=False, index=True)
    publisher_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(String(36), ForeignKey("gallery_categories.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    visibility = Column(SQLEnum(PublicationVisibility), default=PublicationVisibility.PUBLIC, nullable=False)
    publication_status = Column(String(50), default="active", nullable=False)
    view_count = Column(Integer, default=0, nullable=False)
    published_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    unpublished_at = Column(DateTime, nullable=True)

    dashboard = relationship("Dashboard", back_populates="publications")
    category = relationship("GalleryCategory", back_populates="publications")
    publisher = relationship("User")
    views = relationship("DashboardView", back_populates="publication", cascade="all, delete-orphan")

class DashboardView(Base):
    __tablename__ = "dashboard_views"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    publication_id = Column(String(36), ForeignKey("dashboard_publications.id", ondelete="CASCADE"), nullable=False, index=True)
    viewed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    viewer_type = Column(String(50), default="anonymous", nullable=False)

    publication = relationship("DashboardPublication", back_populates="views")
