"""SQLAlchemy models mirroring docs/03-database-schema.md."""
from datetime import date
from sqlalchemy import (
    CheckConstraint, Column, Date, DateTime, Float, ForeignKey, Integer,
    String, Text, UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, relationship

from app.db import Base


class User(Base):
    __tablename__ = "users"
    user_id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False)
    email = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, CheckConstraint("role IN ('customer','reporter','moderator','admin')"),
                  default="customer", nullable=False)
    is_active = Column(Integer, default=1)
    created_at = Column(DateTime, default=None)  # server default set in DDL


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    token = Column(String, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime, default=None)


class FormStep(Base):
    __tablename__ = "form_steps"
    step_id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String, nullable=False)
    prompt = Column(String, nullable=False)
    branch_dep = Column(String, nullable=True)  # public|private|international


class FormField(Base):
    __tablename__ = "form_fields"
    field_id = Column(Integer, primary_key=True, autoincrement=True)
    step_id = Column(Integer, ForeignKey("form_steps.step_id", ondelete="CASCADE"),
                     nullable=False)
    field_name = Column(String, nullable=False)
    field_type = Column(String, nullable=False)
    validation_rules = Column(Text, nullable=True)  # JSON
    show_if = Column(Text, nullable=True)           # JSON condition

    step = relationship("FormStep")


class FormOption(Base):
    __tablename__ = "form_options"
    option_id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(Integer, ForeignKey("form_fields.field_id", ondelete="CASCADE"),
                      nullable=False)
    label = Column(String, nullable=False)
    value = Column(String, nullable=False)
    triggers_branch = Column(String, nullable=True)


class University(Base):
    __tablename__ = "universities"
    id = Column(Integer, primary_key=True, autoincrement=True)
    key = Column(String, unique=True, nullable=False, index=True)
    name = Column(String, nullable=False)
    type = Column(String, nullable=False)   # Public|Private|International
    track = Column(String, nullable=False)  # Engineering|Medical|General
    city = Column(String, nullable=False)
    unit = Column(String, nullable=True)    # A|B|C|D
    min_ssc_gpa = Column(Float, nullable=False)
    min_hsc_gpa = Column(Float, nullable=False)
    min_total_gpa = Column(Float, nullable=False)
    allows_second_timer = Column(Integer, default=1)
    second_timer_penalty = Column(Integer, default=0)
    est_tuition_bdt = Column(Integer, nullable=True)
    gpa_weight_info = Column(String, nullable=True)
    source_url = Column(String, nullable=True)
    last_verified_at = Column(Date, nullable=True)
    is_published = Column(Integer, default=0)
    created_by_user_id = Column(Integer, ForeignKey("users.user_id"), nullable=True)


class UniSubjectRequirement(Base):
    __tablename__ = "uni_subject_requirements"
    id = Column(Integer, primary_key=True, autoincrement=True)
    uni_id = Column(Integer, ForeignKey("universities.id", ondelete="CASCADE"),
                    nullable=False)
    level = Column(String, nullable=False)   # ssc|hsc
    subject = Column(String, nullable=False)  # Physics|Math|Biology|...
    min_gpa = Column(Float, nullable=False, default=3.50)


class CutMarkHistory(Base):
    __tablename__ = "cut_mark_history"
    id = Column(Integer, primary_key=True, autoincrement=True)
    uni_id = Column(Integer, ForeignKey("universities.id", ondelete="CASCADE"),
                    nullable=False)
    unit = Column(String, nullable=False)
    year = Column(Integer, nullable=False)
    cut_mark = Column(Float, nullable=False)
    seats = Column(Integer, nullable=True)
    __table_args__ = (UniqueConstraint("uni_id", "unit", "year"),)


class Scholarship(Base):
    __tablename__ = "scholarships"
    id = Column(Integer, primary_key=True, autoincrement=True)
    uni_id = Column(Integer, ForeignKey("universities.id", ondelete="CASCADE"),
                    nullable=False)
    name = Column(String, nullable=False)
    waiver_type = Column(String, nullable=False)  # merit|need|sibling|alumni|sports|other
    criteria_json = Column(Text, nullable=False)   # JSON
    pct_tuition_waiver = Column(Integer, nullable=False)  # 0-100
    covers_admission_fee = Column(Integer, default=0)
    covers_other_fees = Column(Integer, default=0)
    retention_json = Column(Text, nullable=True)   # JSON fine print
    duration_semesters = Column(Integer, nullable=True)
    stackable = Column(Integer, default=0)
    source_url = Column(String, nullable=False)
    last_verified_at = Column(Date, nullable=True)
    is_published = Column(Integer, default=0)

    university = relationship("University")


class MentorStory(Base):
    __tablename__ = "mentors_stories"
    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    university = Column(String, nullable=False)
    department = Column(String, nullable=False)
    ssc_gpa = Column(Float, nullable=False)
    hsc_gpa = Column(Float, nullable=False)
    is_second_timer = Column(Integer, default=0)
    story_summary = Column(String, nullable=False)
    contact_channel = Column(String, nullable=True)
    is_published = Column(Integer, default=0)
    created_by_user_id = Column(Integer, ForeignKey("users.user_id"), nullable=True)


class MatchSession(Base):
    __tablename__ = "match_sessions"
    result_id = Column(String, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True)
    payload_json = Column(Text, nullable=False)
    result_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=None)


class UniversityEdit(Base):
    __tablename__ = "university_edits"
    edit_id = Column(Integer, primary_key=True, autoincrement=True)
    uni_id = Column(Integer, ForeignKey("universities.id"), nullable=False)
    editor_user_id = Column(Integer, ForeignKey("users.user_id"), nullable=False)
    diff_json = Column(Text, nullable=False)
    source_url = Column(String, nullable=True)
    approved_by = Column(Integer, ForeignKey("users.user_id"), nullable=True)
    status = Column(String, CheckConstraint("status IN ('pending','approved','rejected')"),
                    default="pending")
    note = Column(String, nullable=True)
    created_at = Column(DateTime, default=None)

    university = relationship("University")
