
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, Column, Integer, String, Text, ForeignKey, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

# Load local .env values for development. Render supplies production values
# through the service's Environment settings.
load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./medvision.db")

# Accept standard PostgreSQL URLs from managed database providers and use
# psycopg 3 explicitly.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

engine_options = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite:"):
    engine_options["connect_args"] = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, **engine_options)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, unique=True, index=True)
    name = Column(String, nullable=False)
    age = Column(Integer)
    gender = Column(String)
    phone = Column(String)
    password_hash = Column(String)

    scans = relationship("Scan", back_populates="patient")
    reports = relationship("Report", back_populates="patient")


class Scan(Base):
    __tablename__ = "scans"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("patients.patient_id"))
    scan_date = Column(String)
    findings_scores = Column(Text)

    patient = relationship("Patient", back_populates="scans")


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("patients.patient_id"))
    scan_date = Column(String)
    title = Column(String)
    findings = Column(Text)
    impression = Column(Text)
    limitations = Column(Text)
    reviewer_name = Column(String)

    patient = relationship("Patient", back_populates="reports")


Base.metadata.create_all(bind=engine)

# create_all does not add columns to an existing SQLite database.
if "password_hash" not in {column["name"] for column in inspect(engine).get_columns("patients")}:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE patients ADD COLUMN password_hash VARCHAR"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
