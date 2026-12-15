import os
import re
import io
import json
from datetime import datetime, timedelta
from typing import Optional

from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Depends, Request, Query
from fastapi.responses import HTMLResponse, FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

import sqlalchemy as sa
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, Boolean, Float, desc
from sqlalchemy.orm import declarative_base, sessionmaker, Session

import fitz  # PyMuPDF
import requests
from docx import Document as DocxDocument
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
import openpyxl

# ==========================================
# Paths & Configuration
# ==========================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)
DB_PATH = os.path.join(BASE_DIR, "ppit_doc.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

def resolve_inbox_dir() -> str:
    candidates = [
        os.path.join(ROOT_DIR, "สัญญาจริง"),
        os.path.join(ROOT_DIR, "01_Inbox", "สัญญาจริง"),
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return candidates[0]


INBOX_DIR = resolve_inbox_dir()
MASTER_DATA_DIR = os.path.join(ROOT_DIR, "00_Master_Data")
TEMPLATES_DOCX_DIR = os.path.join(ROOT_DIR, "00_Templates")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
WEB_TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR = os.path.join(BASE_DIR, "static")

OLLAMA_API_URL = "http://localhost:11434/api/generate"

os.makedirs(UPLOADS_DIR, exist_ok=True)
os.makedirs(STATIC_DIR, exist_ok=True)
os.makedirs(WEB_TEMPLATES_DIR, exist_ok=True)

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# ==========================================
# Database Models
# ==========================================
class Contract(Base):
    __tablename__ = "contracts"
    id = Column(Integer, primary_key=True, index=True)
    doc_internal_no = Column(String, default="")
    contract_number = Column(String, index=True, default="")
    title = Column(String, default="")
    customer_name = Column(String, default="")
    contract_type = Column(String, default="ซื้อขายคอมพิวเตอร์")
    description = Column(Text, default="")
    extracted_text = Column(Text, default="")
    file_path = Column(String, default="")
    amount = Column(Float, default=0.0)
    guarantee_percent = Column(Float, default=5.0)
    guarantee_amount = Column(Float, default=0.0)
    start_date = Column(DateTime, nullable=True)
    due_date = Column(DateTime, nullable=True)
    warranty_end_date = Column(DateTime, nullable=True)
    status = Column(String, default="active")  # active, near_due, overdue, completed, void
    guarantee_status = Column(String, default="holding")  # holding, refund_requested, refunded
    is_void = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True, index=True)
    doc_number = Column(String, index=True, default="")
    title = Column(String, default="")
    doc_type = Column(String, default="DELIVERY")  # DELIVERY, REFUND_GUARANTEE, EXTENSION, SITE_ACCESS, GENERAL
    recipient = Column(String, default="")
    reference = Column(String, default="")
    attachments = Column(String, default="-")
    content = Column(Text, default="")
    contract_id = Column(Integer, nullable=True)
    customer_name = Column(String, default="")
    is_approved = Column(Boolean, default=False)
    approval_pin = Column(String, default="")
    signer_name = Column(String, default="")
    signer_title = Column(String, default="")
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    action = Column(String, default="")
    module = Column(String, default="")
    detail = Column(Text, default="")
    user_name = Column(String, default="ผู้ใช้งานระบบ")
    created_at = Column(DateTime, default=datetime.utcnow)


Base.metadata.create_all(bind=engine)


def auto_upgrade_schema():
    """Safely add missing columns to existing SQLite tables without losing data."""
    inspector = sa.inspect(engine)
    with engine.connect() as conn:
        contract_cols = {c["name"] for c in inspector.get_columns("contracts")}
        contract_additions = [
            ("doc_internal_no", "VARCHAR DEFAULT ''"),
            ("customer_name", "VARCHAR DEFAULT ''"),
            ("contract_type", "VARCHAR DEFAULT 'ซื้อขายคอมพิวเตอร์'"),
            ("extracted_text", "TEXT DEFAULT ''"),
            ("guarantee_percent", "FLOAT DEFAULT 5.0"),
            ("guarantee_amount", "FLOAT DEFAULT 0.0"),
            ("start_date", "DATETIME"),
            ("warranty_end_date", "DATETIME"),
            ("guarantee_status", "VARCHAR DEFAULT 'holding'"),
        ]
        for col_name, col_type in contract_additions:
            if col_name not in contract_cols:
                conn.execute(sa.text(f"ALTER TABLE contracts ADD COLUMN {col_name} {col_type}"))
                conn.commit()

        doc_cols = {c["name"] for c in inspector.get_columns("documents")}
        doc_additions = [
            ("doc_number", "VARCHAR DEFAULT ''"),
            ("doc_type", "VARCHAR DEFAULT 'DELIVERY'"),
            ("recipient", "VARCHAR DEFAULT ''"),
            ("reference", "VARCHAR DEFAULT ''"),
            ("attachments", "VARCHAR DEFAULT '-'"),
            ("customer_name", "VARCHAR DEFAULT ''"),
            ("signer_name", "VARCHAR DEFAULT ''"),
            ("signer_title", "VARCHAR DEFAULT ''"),
            ("approved_at", "DATETIME"),
        ]
        for col_name, col_type in doc_additions:
            if col_name not in doc_cols:
                conn.execute(sa.text(f"ALTER TABLE documents ADD COLUMN {col_name} {col_type}"))
                conn.commit()


auto_upgrade_schema()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ==========================================
# Helper Functions
# ==========================================
THAI_MONTHS = [
    "", "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
]


def format_thai_date(dt: Optional[datetime] = None) -> str:
    if dt is None:
        dt = datetime.now()
    return f"{dt.day} {THAI_MONTHS[dt.month]} {dt.year + 543}"


def parse_date_str(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str or date_str.strip() in ("", "-"):
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(date_str.strip(), fmt)
        except ValueError:
            continue
    return None


def get_company_profile() -> dict:
    path = os.path.join(MASTER_DATA_DIR, "company_profile.json")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "company_name_th": "ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที",
        "company_name_en": "Pacific Plus IT Limited Partnership",
        "short_code": "PPIT",
        "tax_id": "0000000000000",
        "address_th": "กรอกที่อยู่สำนักงานใหญ่ของห้างฯ ที่นี่",
        "phone": "042-000-000",
        "email": "contact@ppit.co.th",
        "bank_account": {
            "bank_name": "ธนาคารกรุงไทย จำกัด (มหาชน)",
            "account_name": "ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที",
            "account_number": "000-0-00000-0",
        },
    }


def save_company_profile(data: dict):
    os.makedirs(MASTER_DATA_DIR, exist_ok=True)
    path = os.path.join(MASTER_DATA_DIR, "company_profile.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def get_authority_matrix() -> dict:
    path = os.path.join(MASTER_DATA_DIR, "authority_matrix.json")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "managing_partner": {
            "name": "ชื่อ-นามสกุล หุ้นส่วนผู้จัดการ",
            "title": "หุ้นส่วนผู้จัดการ",
            "approval_pin": "9999",
            "scope": ["ALL"],
        },
        "appointed_signatories": [
            {
                "appointee_id": "APP-01",
                "name": "ผู้จัดการโครงการ (ผู้รับมอบอำนาจ)",
                "title": "ผู้จัดการโครงการ",
                "approval_pin": "1234",
                "allowed_doc_types": ["DELIVERY", "SITE_ACCESS", "Site-Access", "PM-Report"],
                "status": "ACTIVE",
            }
        ],
    }


def extract_text_from_pdf(file_path: str, max_pages: int = 10) -> str:
    try:
        doc = fitz.open(file_path)
        texts = []
        for idx in range(min(len(doc), max_pages)):
            texts.append(doc[idx].get_text())
        doc.close()
        return "\n".join(texts).strip()
    except Exception as e:
        return f"ไม่สามารถอ่านข้อความจาก PDF ได้: {e}"


def parse_contract_filename(filename: str) -> dict:
    m_num = re.search(r"(?:เอกสาร)?เลขที่\s*(\d+)", filename)
    doc_no = f"เลขที่ {m_num.group(1)}" if m_num else ""

    m_type = re.search(r"สัญญาประเภท\s*([^\s]+)", filename)
    c_type = m_type.group(1).strip() if m_type else "ซื้อขายคอมพิวเตอร์"
    c_type = re.sub(r"สัญญาเลขที่.*", "", c_type).strip() or "ซื้อขายคอมพิวเตอร์"

    m_cno = re.search(r"สัญญาเลขที่\s*(.+?)\s*หน่วยงาน", filename)
    contract_no = m_cno.group(1).strip() if m_cno else ""

    m_dept = re.search(r"หน่วยงาน\s*(.+?)\.pdf$", filename, re.IGNORECASE)
    dept = m_dept.group(1).strip().rstrip(".") if m_dept else "ไม่ระบุหน่วยงาน"

    # Infer Buddhist year if present in contract_no (e.g., 2566, 2567, 2568, 2569)
    m_year = re.search(r"(256[5-9]|257[0-5])", contract_no)
    be_year = int(m_year.group(1)) if m_year else datetime.now().year + 543
    ad_year = be_year - 543

    return {
        "doc_internal_no": doc_no,
        "contract_type": c_type,
        "contract_number": contract_no or filename.replace(".pdf", "")[:40],
        "customer_name": dept,
        "ad_year": ad_year,
    }


def compute_contract_status(c: Contract) -> str:
    if c.is_void or c.status == "void":
        return "void"
    if c.status == "completed":
        return "completed"
    if c.due_date:
        days_left = (c.due_date - datetime.now()).days
        if days_left < 0:
            return "overdue"
        if days_left <= 30:
            return "near_due"
    return c.status or "active"


def generate_doc_number(db: Session) -> str:
    now = datetime.now()
    prefix = f"PPIT-{now.strftime('%Y%m%d')}-00-"
    count = db.query(Document).filter(Document.doc_number.like(f"{prefix}%")).count() + 1
    return f"{prefix}{count:04d}"


def log_audit(db: Session, action: str, module: str, detail: str, user_name: str = "ผู้ใช้งานระบบ"):
    db.add(AuditLog(action=action, module=module, detail=detail, user_name=user_name))
    db.commit()


def import_inbox_contracts(db: Session) -> dict:
    inbox_path = resolve_inbox_dir()
    if not os.path.exists(inbox_path):
        return {"imported": 0, "total_files": 0, "message": "ไม่พบโฟลเดอร์ สัญญาจริง"}

    files = sorted([f for f in os.listdir(inbox_path) if f.lower().endswith(".pdf")])
    existing_paths = {c.file_path for c in db.query(Contract).all() if c.file_path}
    existing_numbers = {c.contract_number for c in db.query(Contract).all() if c.contract_number}

    imported = 0
    for f in files:
        full_path = os.path.join(inbox_path, f)
        if full_path in existing_paths:
            continue
        info = parse_contract_filename(f)
        if info["contract_number"] in existing_numbers:
            continue

        start_dt = datetime(info["ad_year"], 1, 15)
        due_dt = datetime(info["ad_year"], 12, 31)
        warranty_dt = due_dt + timedelta(days=365)

        now = datetime.now()
        if due_dt < now - timedelta(days=30):
            status = "completed"
        elif due_dt < now:
            status = "overdue"
        elif (due_dt - now).days <= 30:
            status = "near_due"
        else:
            status = "active"

        c = Contract(
            doc_internal_no=info["doc_internal_no"],
            contract_number=info["contract_number"],
            title=f"สัญญา{info['contract_type']} - {info['customer_name']}",
            customer_name=info["customer_name"],
            contract_type=info["contract_type"],
            description=f"นำเข้าจากแฟ้มสัญญาตัวจริง: {f}",
            file_path=full_path,
            amount=0.0,
            guarantee_percent=5.0,
            guarantee_amount=0.0,
            start_date=start_dt,
            due_date=due_dt,
            warranty_end_date=warranty_dt,
            status=status,
            guarantee_status="holding",
        )
        db.add(c)
        existing_paths.add(full_path)
        existing_numbers.add(info["contract_number"])
        imported += 1

    if imported > 0:
        db.commit()
        log_audit(db, "IMPORT_INBOX", "CONTRACTS", f"สแกนและนำเข้าสัญญาตัวจริงจากโฟลเดอร์ 01_Inbox จำนวน {imported} ฉบับ")

    return {
        "imported": imported,
        "total_files": len(files),
        "message": f"นำเข้าสัญญาใหม่สำเร็จ {imported} ฉบับ (จากไฟล์ทั้งหมด {len(files)} ไฟล์)",
    }


def initial_bootstrap():
    """Clean up dummy test records if any and auto-import real contracts from 01_Inbox."""
    db = SessionLocal()
    try:
        # Remove old dummy "ssss" test records if present
        dummies = db.query(Contract).filter(Contract.title == "ssss").all()
        if dummies:
            for d in dummies:
                db.delete(d)
            db.commit()

        # Import real contracts on first start if table is empty
        if db.query(Contract).count() == 0:
            import_inbox_contracts(db)
    finally:
        db.close()


initial_bootstrap()

# ==========================================
# FastAPI App & Routes
# ==========================================
app = FastAPI(title="PPIT Document & Contract Management System", version="2.0.0")
templates = Jinja2Templates(directory=WEB_TEMPLATES_DIR)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", response_class=HTMLResponse)
async def read_root(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={"request": request, "company": get_company_profile()},
    )


# ------------------------------------------
# Dashboard API
# ------------------------------------------
@app.get("/api/dashboard")
async def get_dashboard(db: Session = Depends(get_db)):
    now = datetime.now()
    contracts = db.query(Contract).filter(Contract.is_void == False).all()
    docs = db.query(Document).all()

    total_contracts = len(contracts)
    total_amount = sum(c.amount or 0.0 for c in contracts)
    total_guarantee_holding = sum(
        (c.guarantee_amount or 0.0) for c in contracts if c.guarantee_status == "holding"
    )
    pending_docs = [d for d in docs if not d.is_approved]
    approved_docs = [d for d in docs if d.is_approved]

    status_counts = {"active": 0, "near_due": 0, "overdue": 0, "completed": 0}
    alerts = []
    agency_counts = {}

    for c in contracts:
        eff_status = compute_contract_status(c)
        if eff_status in status_counts:
            status_counts[eff_status] += 1

        dept = (c.customer_name or "ไม่ระบุหน่วยงาน").strip()
        agency_counts[dept] = agency_counts.get(dept, 0) + 1

        if c.due_date and eff_status in ("near_due", "overdue"):
            days_left = (c.due_date - now).days
            alerts.append({
                "id": c.id,
                "contract_number": c.contract_number,
                "doc_internal_no": c.doc_internal_no,
                "customer_name": c.customer_name,
                "title": c.title,
                "due_date": c.due_date.strftime("%Y-%m-%d"),
                "days_left": days_left,
                "status": eff_status,
                "amount": c.amount or 0.0,
            })

    alerts.sort(key=lambda x: x["days_left"])
    top_agencies = sorted(agency_counts.items(), key=lambda x: x[1], reverse=True)[:8]

    recent_logs = db.query(AuditLog).order_by(desc(AuditLog.id)).limit(8).all()

    return {
        "kpis": {
            "total_contracts": total_contracts,
            "active_contracts": status_counts["active"],
            "near_due_contracts": status_counts["near_due"],
            "overdue_contracts": status_counts["overdue"],
            "completed_contracts": status_counts["completed"],
            "total_amount": total_amount,
            "total_guarantee_holding": total_guarantee_holding,
            "pending_approvals": len(pending_docs),
            "approved_documents": len(approved_docs),
        },
        "alerts": alerts[:15],
        "agency_chart": {
            "labels": [a[0] for a in top_agencies],
            "counts": [a[1] for a in top_agencies],
        },
        "status_counts": status_counts,
        "recent_logs": [
            {
                "id": l.id,
                "action": l.action,
                "module": l.module,
                "detail": l.detail,
                "user_name": l.user_name,
                "created_at": l.created_at.strftime("%Y-%m-%d %H:%M"),
            }
            for l in recent_logs
        ],
    }


# ------------------------------------------
# Contracts API
# ------------------------------------------
def serialize_contract(c: Contract) -> dict:
    eff_status = compute_contract_status(c)
    return {
        "id": c.id,
        "doc_internal_no": c.doc_internal_no or "",
        "contract_number": c.contract_number or "",
        "title": c.title or "",
        "customer_name": c.customer_name or "",
        "contract_type": c.contract_type or "",
        "description": c.description or "",
        "amount": c.amount or 0.0,
        "guarantee_percent": c.guarantee_percent or 5.0,
        "guarantee_amount": c.guarantee_amount or 0.0,
        "start_date": c.start_date.strftime("%Y-%m-%d") if c.start_date else "",
        "due_date": c.due_date.strftime("%Y-%m-%d") if c.due_date else "",
        "warranty_end_date": c.warranty_end_date.strftime("%Y-%m-%d") if c.warranty_end_date else "",
        "status": eff_status,
        "raw_status": c.status,
        "guarantee_status": c.guarantee_status or "holding",
        "is_void": bool(c.is_void),
        "file_path": c.file_path or "",
        "has_file": bool(c.file_path and os.path.exists(c.file_path)),
        "has_extracted_text": bool(c.extracted_text),
        "created_at": c.created_at.strftime("%Y-%m-%d") if c.created_at else "",
    }


@app.get("/api/contracts")
async def list_contracts(
    q: Optional[str] = None,
    status: Optional[str] = None,
    guarantee_status: Optional[str] = None,
    contract_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Contract)
    if q:
        like = f"%{q}%"
        query = query.filter(
            sa.or_(
                Contract.contract_number.ilike(like),
                Contract.doc_internal_no.ilike(like),
                Contract.title.ilike(like),
                Contract.customer_name.ilike(like),
                Contract.description.ilike(like),
                Contract.extracted_text.ilike(like),
            )
        )
    if guarantee_status and guarantee_status != "ALL":
        query = query.filter(Contract.guarantee_status == guarantee_status)
    if contract_type and contract_type != "ALL":
        query = query.filter(Contract.contract_type.ilike(f"%{contract_type}%"))

    contracts = query.order_by(desc(Contract.id)).all()
    results = [serialize_contract(c) for c in contracts]

    if status and status != "ALL":
        results = [r for r in results if r["status"] == status]

    return results


@app.post("/api/contracts")
async def create_contract(
    contract_number: str = Form(...),
    title: str = Form(...),
    customer_name: str = Form(...),
    contract_type: str = Form("ซื้อขายคอมพิวเตอร์"),
    doc_internal_no: str = Form(""),
    amount: float = Form(0.0),
    guarantee_percent: float = Form(5.0),
    start_date: str = Form(""),
    due_date: str = Form(""),
    warranty_end_date: str = Form(""),
    description: str = Form(""),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    file_path = ""
    extracted = ""
    if file and file.filename:
        safe_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{file.filename}"
        file_path = os.path.join(UPLOADS_DIR, safe_name)
        with open(file_path, "wb") as f_out:
            f_out.write(await file.read())
        if file.filename.lower().endswith(".pdf"):
            extracted = extract_text_from_pdf(file_path, max_pages=5)

    g_amount = round(amount * (guarantee_percent / 100.0), 2)
    c = Contract(
        doc_internal_no=doc_internal_no,
        contract_number=contract_number,
        title=title,
        customer_name=customer_name,
        contract_type=contract_type,
        amount=amount,
        guarantee_percent=guarantee_percent,
        guarantee_amount=g_amount,
        start_date=parse_date_str(start_date),
        due_date=parse_date_str(due_date),
        warranty_end_date=parse_date_str(warranty_end_date),
        description=description,
        extracted_text=extracted,
        file_path=file_path,
        status="active",
        guarantee_status="holding",
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    log_audit(db, "CREATE_CONTRACT", "CONTRACTS", f"เพิ่มสัญญาใหม่ {c.contract_number} ({c.customer_name})")
    return {"message": "บันทึกสัญญาสำเร็จ", "contract": serialize_contract(c)}


class ContractUpdatePayload(BaseModel):
    doc_internal_no: Optional[str] = None
    contract_number: Optional[str] = None
    title: Optional[str] = None
    customer_name: Optional[str] = None
    contract_type: Optional[str] = None
    amount: Optional[float] = None
    guarantee_percent: Optional[float] = None
    guarantee_amount: Optional[float] = None
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    warranty_end_date: Optional[str] = None
    status: Optional[str] = None
    guarantee_status: Optional[str] = None
    description: Optional[str] = None


@app.put("/api/contracts/{contract_id}")
async def update_contract(contract_id: int, payload: ContractUpdatePayload, db: Session = Depends(get_db)):
    c = db.query(Contract).filter_by(id=contract_id).first()
    if not c:
        raise HTTPException(404, "ไม่พบสัญญาที่ระบุ")

    if payload.doc_internal_no is not None:
        c.doc_internal_no = payload.doc_internal_no
    if payload.contract_number is not None:
        c.contract_number = payload.contract_number
    if payload.title is not None:
        c.title = payload.title
    if payload.customer_name is not None:
        c.customer_name = payload.customer_name
    if payload.contract_type is not None:
        c.contract_type = payload.contract_type
    if payload.amount is not None:
        c.amount = payload.amount
    if payload.guarantee_percent is not None:
        c.guarantee_percent = payload.guarantee_percent
    if payload.guarantee_amount is not None:
        c.guarantee_amount = payload.guarantee_amount
    elif payload.amount is not None:
        c.guarantee_amount = round(c.amount * ((c.guarantee_percent or 5.0) / 100.0), 2)
    if payload.start_date is not None:
        c.start_date = parse_date_str(payload.start_date)
    if payload.due_date is not None:
        c.due_date = parse_date_str(payload.due_date)
    if payload.warranty_end_date is not None:
        c.warranty_end_date = parse_date_str(payload.warranty_end_date)
    if payload.status is not None:
        c.status = payload.status
        c.is_void = payload.status == "void"
    if payload.guarantee_status is not None:
        c.guarantee_status = payload.guarantee_status
    if payload.description is not None:
        c.description = payload.description

    db.commit()
    db.refresh(c)
    log_audit(db, "UPDATE_CONTRACT", "CONTRACTS", f"อัปเดตข้อมูลสัญญา {c.contract_number}")
    return {"message": "อัปเดตสัญญาสำเร็จ", "contract": serialize_contract(c)}


@app.delete("/api/contracts/{contract_id}")
async def delete_contract(contract_id: int, db: Session = Depends(get_db)):
    c = db.query(Contract).filter_by(id=contract_id).first()
    if not c:
        raise HTTPException(404, "ไม่พบสัญญา")
    c_no = c.contract_number
    db.delete(c)
    db.commit()
    log_audit(db, "DELETE_CONTRACT", "CONTRACTS", f"ลบสัญญา {c_no}")
    return {"message": "ลบสัญญาสำเร็จ"}


@app.post("/api/contracts/scan-inbox")
async def scan_inbox_endpoint(db: Session = Depends(get_db)):
    return import_inbox_contracts(db)


@app.get("/api/contracts/{contract_id}/file")
async def view_contract_file(contract_id: int, db: Session = Depends(get_db)):
    c = db.query(Contract).filter_by(id=contract_id).first()
    if not c or not c.file_path or not os.path.exists(c.file_path):
        raise HTTPException(404, "ไม่พบไฟล์สัญญาในเครื่อง")
    return FileResponse(
        path=c.file_path,
        media_type="application/pdf",
        filename=os.path.basename(c.file_path),
    )


@app.post("/api/contracts/{contract_id}/extract")
async def extract_contract_pdf(contract_id: int, db: Session = Depends(get_db)):
    c = db.query(Contract).filter_by(id=contract_id).first()
    if not c or not c.file_path or not os.path.exists(c.file_path):
        raise HTTPException(404, "ไม่พบไฟล์ PDF ของสัญญานี้")
    text = extract_text_from_pdf(c.file_path, max_pages=6)
    c.extracted_text = text
    db.commit()
    return {
        "contract_id": c.id,
        "text_length": len(text),
        "preview": text[:2000] if text else "(ไฟล์ PDF นี้อาจเป็นภาพสแกน ไม่มีข้อความฝังอยู่ในไฟล์)",
    }


@app.post("/api/contracts/{contract_id}/refund-status")
async def cycle_refund_status(contract_id: int, status: str = Query(...), db: Session = Depends(get_db)):
    c = db.query(Contract).filter_by(id=contract_id).first()
    if not c:
        raise HTTPException(404, "ไม่พบสัญญา")
    c.guarantee_status = status
    db.commit()
    log_audit(db, "GUARANTEE_UPDATE", "CONTRACTS", f"เปลี่ยนสถานะหลักประกันสัญญา {c.contract_number} เป็น {status}")
    return {"message": "อัปเดตสถานะหลักประกันแล้ว", "guarantee_status": c.guarantee_status}


# ------------------------------------------
# Official Letters / Documents API
# ------------------------------------------
def serialize_doc(d: Document) -> dict:
    return {
        "id": d.id,
        "doc_number": d.doc_number or f"DOC-{d.id:04d}",
        "title": d.title or "",
        "doc_type": d.doc_type or "GENERAL",
        "recipient": d.recipient or "",
        "reference": d.reference or "",
        "attachments": d.attachments or "-",
        "content": d.content or "",
        "contract_id": d.contract_id,
        "customer_name": d.customer_name or "",
        "is_approved": bool(d.is_approved),
        "signer_name": d.signer_name or "",
        "signer_title": d.signer_title or "",
        "approved_at": d.approved_at.strftime("%Y-%m-%d %H:%M") if d.approved_at else "",
        "created_at": d.created_at.strftime("%Y-%m-%d %H:%M") if d.created_at else "",
        "thai_date": format_thai_date(d.created_at),
    }


@app.get("/api/documents")
async def list_documents(status: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Document)
    if status == "pending":
        q = q.filter(Document.is_approved == False)
    elif status == "approved":
        q = q.filter(Document.is_approved == True)
    docs = q.order_by(desc(Document.id)).all()
    return [serialize_doc(d) for d in docs]


class DocumentCreatePayload(BaseModel):
    title: str
    doc_type: str = "DELIVERY"
    recipient: str
    reference: Optional[str] = ""
    attachments: Optional[str] = "-"
    content: str
    contract_id: Optional[int] = None
    customer_name: Optional[str] = ""


@app.post("/api/documents")
async def create_document(payload: DocumentCreatePayload, db: Session = Depends(get_db)):
    doc_no = generate_doc_number(db)
    doc = Document(
        doc_number=doc_no,
        title=payload.title,
        doc_type=payload.doc_type,
        recipient=payload.recipient,
        reference=payload.reference or "",
        attachments=payload.attachments or "-",
        content=payload.content,
        contract_id=payload.contract_id,
        customer_name=payload.customer_name or "",
        is_approved=False,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    log_audit(db, "DRAFT_DOCUMENT", "DOCUMENTS", f"ร่างหนังสือราชการ {doc_no}: {doc.title}")
    return {"message": "บันทึกร่างหนังสือราชการสำเร็จ", "document": serialize_doc(doc)}


@app.delete("/api/documents/{doc_id}")
async def delete_document(doc_id: int, db: Session = Depends(get_db)):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(404, "ไม่พบเอกสาร")
    dno = doc.doc_number
    db.delete(doc)
    db.commit()
    log_audit(db, "DELETE_DOCUMENT", "DOCUMENTS", f"ลบหนังสือ {dno}")
    return {"message": "ลบเอกสารสำเร็จ"}


class AIDraftPayload(BaseModel):
    doc_type: str
    customer_name: str
    contract_number: str
    extra_notes: Optional[str] = ""


@app.post("/api/documents/ai-assist")
async def ai_assist_draft(payload: AIDraftPayload):
    """Use local Ollama if available, otherwise return polished standard Thai official letter text."""
    company = get_company_profile().get("company_name_th", "ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที")
    prompt = (
        f"ช่วยร่างเนื้อความหนังสือราชการภาษาไทยอย่างสุภาพและเป็นทางการ สำหรับ {company} "
        f"ประเภทหนังสือ: {payload.doc_type}, ส่งถึงหน่วยงาน: {payload.customer_name}, "
        f"อ้างถึงสัญญาเลขที่: {payload.contract_number}, รายละเอียดเพิ่มเติม: {payload.extra_notes} "
        f"ตอบเฉพาะย่อหน้าเนื้อความหนังสือ 2 ย่อหน้า ไม่ต้องใส่หัวจดหมายหรือคำลงท้าย"
    )
    try:
        resp = requests.post(
            OLLAMA_API_URL,
            json={"model": "gemma4:26b", "prompt": prompt, "stream": False},
            timeout=8,
        )
        if resp.status_code == 200:
            ai_text = resp.json().get("response", "").strip()
            if ai_text:
                return {"source": "ollama", "content": ai_text}
    except Exception:
        pass

    # Fallback polished templates
    templates_map = {
        "DELIVERY": (
            f"ตามที่ {company} ได้ทำสัญญากับ {payload.customer_name} ตามสัญญาเลขที่ {payload.contract_number} นั้น\n\n"
            f"บัดนี้ ห้างฯ ได้ดำเนินการจัดส่งพัสดุและติดตั้งระบบตามรายการและเงื่อนไขในสัญญาครบถ้วนถูกต้องเรียบร้อยแล้ว "
            f"{payload.extra_notes or ''} จึงเรียนมาเพื่อโปรดแต่งตั้งคณะกรรมการตรวจรับพัสดุและดำเนินการเบิกจ่ายเงินให้แก่ห้างฯ ต่อไป"
        ),
        "REFUND_GUARANTEE": (
            f"ตามที่ {company} ได้ทำสัญญากับ {payload.customer_name} ตามสัญญาเลขที่ {payload.contract_number} "
            f"และได้วางหลักประกันสัญญาไว้กับหน่วยงานนั้น\n\n"
            f"บัดนี้ ระยะเวลารับประกันความชำรุดบกพร่องตามสัญญาได้สิ้นสุดลงเรียบร้อยแล้ว โดยไม่มีภาระผูกพันใดๆ คงค้าง "
            f"{payload.extra_notes or ''} ห้างฯ จึงใคร่ขอความอนุเคราะห์คืนหลักประกันสัญญาดังกล่าวให้แก่ห้างฯ ด้วย"
        ),
        "EXTENSION": (
            f"ตามที่ {company} ได้ทำสัญญากับ {payload.customer_name} ตามสัญญาเลขที่ {payload.contract_number} นั้น\n\n"
            f"เนื่องจากมีเหตุจำเป็นอันมิใช่ความผิดของห้างฯ {payload.extra_notes or '(อยู่ระหว่างรอส่งมอบชิ้นส่วนจากผู้ผลิต/ความพร้อมของพื้นที่ติดตั้ง)'} "
            f"ห้างฯ จึงใคร่ขอความอนุเคราะห์พิจารณาอนุมัติขยายระยะเวลาการส่งมอบงานตามสัญญาดังกล่าว เพื่อให้งานแล้วเสร็จสมบูรณ์และเกิดประโยชน์สูงสุดแก่ทางราชการ"
        ),
        "SITE_ACCESS": (
            f"ตามที่ {company} ได้ทำสัญญากับ {payload.customer_name} ตามสัญญาเลขที่ {payload.contract_number} นั้น\n\n"
            f"ห้างฯ จึงใคร่ขออนุญาตส่งเจ้าหน้าที่และทีมวิศวกรเข้าพื้นที่เพื่อดำเนินการสำรวจ/ติดตั้งและทดสอบระบบตามสัญญา "
            f"{payload.extra_notes or ''} โดยห้างฯ จะปฏิบัติตามระเบียบและความปลอดภัยของหน่วยงานอย่างเคร่งครัด"
        ),
    }
    return {
        "source": "standard_template",
        "content": templates_map.get(
            payload.doc_type,
            f"ตามที่ {company} ได้ประสานงานกับ {payload.customer_name} อ้างถึงสัญญาเลขที่ {payload.contract_number} นั้น\n\n{payload.extra_notes or 'จึงเรียนมาเพื่อโปรดพิจารณาและดำเนินการในส่วนที่เกี่ยวข้องต่อไป'}",
        ),
    }


@app.get("/api/documents/{doc_id}/export-docx")
async def export_document_docx(doc_id: int, db: Session = Depends(get_db)):
    doc_rec = db.query(Document).filter_by(id=doc_id).first()
    if not doc_rec:
        raise HTTPException(404, "ไม่พบเอกสาร")

    company = get_company_profile()
    tpl_path = os.path.join(TEMPLATES_DOCX_DIR, "official_letter_template.docx")

    replacements = {
        "{{COMPANY_NAME}}": company.get("company_name_th", "ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที"),
        "{{COMPANY_ADDRESS}}": company.get("address_th", ""),
        "{{COMPANY_PHONE}}": company.get("phone", ""),
        "{{COMPANY_EMAIL}}": company.get("email", ""),
        "{{COMPANY_TAX_ID}}": company.get("tax_id", ""),
        "{{OUTGOING_LETTER_NO}}": doc_rec.doc_number or f"PPIT-{doc_rec.id:04d}",
        "{{DOC_DATE_THAI}}": format_thai_date(doc_rec.created_at),
        "{{SUBJECT}}": doc_rec.title or "",
        "{{RECIPIENT_TITLE}}": doc_rec.recipient or "",
        "{{REFERENCE_TEXT}}": doc_rec.reference or "-",
        "{{ATTACHMENTS_TEXT}}": doc_rec.attachments or "-",
        "{{BODY_CONTENT}}": doc_rec.content or "",
        "{{SIGNATURE_BLOCK}}": "[ ลงนามดิจิทัลอนุมัติแล้ว ]" if doc_rec.is_approved else "................................................",
        "{{SIGNER_NAME}}": doc_rec.signer_name or "หุ้นส่วนผู้จัดการ",
        "{{SIGNER_TITLE}}": doc_rec.signer_title or "หุ้นส่วนผู้จัดการ",
        "{{CONTROL_NO}}": doc_rec.doc_number or str(doc_rec.id),
        "{{DOC_STATUS}}": "APPROVED" if doc_rec.is_approved else "DRAFT",
    }

    if os.path.exists(tpl_path):
        docx = DocxDocument(tpl_path)
        for p in docx.paragraphs:
            for k, v in replacements.items():
                if k in p.text:
                    for run in p.runs:
                        if k in run.text:
                            run.text = run.text.replace(k, v)
                    if k in p.text:
                        p.text = p.text.replace(k, v)
        for sec in docx.sections:
            for p in sec.footer.paragraphs:
                for k, v in replacements.items():
                    if k in p.text:
                        p.text = p.text.replace(k, v)
    else:
        docx = DocxDocument()
        for sec in docx.sections:
            sec.top_margin = Inches(1.5)
            sec.left_margin = Inches(1.5)
            sec.right_margin = Inches(1.0)
            sec.bottom_margin = Inches(1.0)
        style = docx.styles["Normal"]
        style.font.name = "TH Sarabun New"
        style.font.size = Pt(16)
        p = docx.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        p.add_run(f"{replacements['{{COMPANY_NAME}}']}\n{replacements['{{COMPANY_ADDRESS}}']}")
        docx.add_paragraph(f"ที่ {replacements['{{OUTGOING_LETTER_NO}}']}")
        docx.add_paragraph(f"วันที่ {replacements['{{DOC_DATE_THAI}}']}").alignment = WD_ALIGN_PARAGRAPH.CENTER
        docx.add_paragraph(f"เรื่อง  {replacements['{{SUBJECT}}']}\nเรียน  {replacements['{{RECIPIENT_TITLE}}']}\nอ้างถึง  {replacements['{{REFERENCE_TEXT}}']}\nสิ่งที่ส่งมาด้วย  {replacements['{{ATTACHMENTS_TEXT}}']}")
        docx.add_paragraph(replacements["{{BODY_CONTENT}}"])
        docx.add_paragraph(f"\nขอแสดงความนับถือ\n\n{replacements['{{SIGNATURE_BLOCK}}']}\n({replacements['{{SIGNER_NAME}}']})\n{replacements['{{SIGNER_TITLE}}']}").alignment = WD_ALIGN_PARAGRAPH.CENTER

    buf = io.BytesIO()
    docx.save(buf)
    buf.seek(0)
    filename = f"{doc_rec.doc_number or 'document'}.docx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ------------------------------------------
# Approval Workflow API
# ------------------------------------------
class ApprovePayload(BaseModel):
    document_id: int
    pin: str


@app.post("/api/approval/verify")
async def approve_document(payload: ApprovePayload, db: Session = Depends(get_db)):
    doc = db.query(Document).filter_by(id=payload.document_id).first()
    if not doc:
        raise HTTPException(404, "ไม่พบเอกสาร")

    matrix = get_authority_matrix()
    mp = matrix.get("managing_partner", {})
    signer_name = None
    signer_title = None

    if payload.pin == str(mp.get("approval_pin", "9999")):
        signer_name = mp.get("name", "หุ้นส่วนผู้จัดการ")
        signer_title = mp.get("title", "หุ้นส่วนผู้จัดการ")
    else:
        for ap in matrix.get("appointed_signatories", []):
            if payload.pin == str(ap.get("approval_pin", "")):
                allowed = ap.get("allowed_doc_types", [])
                if doc.doc_type in allowed or "ALL" in allowed or doc.doc_type in ("DELIVERY", "SITE_ACCESS"):
                    signer_name = ap.get("name", "ผู้รับมอบอำนาจ")
                    signer_title = ap.get("title", "ผู้จัดการโครงการ")
                    break
                else:
                    raise HTTPException(
                        403,
                        f"ผู้รับมอบอำนาจไม่มีสิทธิ์ลงนามหนังสือประเภท {doc.doc_type} (ต้องใช้ PIN หุ้นส่วนผู้จัดการ)",
                    )

    if not signer_name:
        raise HTTPException(400, "รหัส PIN ไม่ถูกต้อง")

    doc.is_approved = True
    doc.approval_pin = payload.pin
    doc.signer_name = signer_name
    doc.signer_title = signer_title
    doc.approved_at = datetime.now()
    db.commit()

    log_audit(db, "APPROVE_DOC", "APPROVAL", f"อนุมัติหนังสือ {doc.doc_number} โดย {signer_name}", user_name=signer_name)
    return {
        "message": f"อนุมัติและลงนามสำเร็จ โดย {signer_name}",
        "document": serialize_doc(doc),
    }


# ------------------------------------------
# Reports, Export Excel, Settings & Audit API
# ------------------------------------------
@app.get("/api/reports/export-contracts-excel")
async def export_contracts_excel(db: Session = Depends(get_db)):
    contracts = db.query(Contract).order_by(desc(Contract.id)).all()
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "ทะเบียนสัญญา PPIT"

    headers = [
        "ลำดับ", "เลขที่ภายใน", "เลขที่สัญญา", "หน่วยงานคู่สัญญา",
        "ประเภทสัญญา", "ชื่อสัญญา", "มูลค่าสัญญา (บาท)",
        "หลักประกัน (บาท)", "สถานะหลักประกัน", "วันเริ่มต้น",
        "วันครบกำหนด", "สถานะสัญญา",
    ]
    ws.append(headers)

    for idx, c in enumerate(contracts, start=1):
        ws.append([
            idx,
            c.doc_internal_no or "",
            c.contract_number or "",
            c.customer_name or "",
            c.contract_type or "",
            c.title or "",
            c.amount or 0.0,
            c.guarantee_amount or 0.0,
            c.guarantee_status or "holding",
            c.start_date.strftime("%Y-%m-%d") if c.start_date else "",
            c.due_date.strftime("%Y-%m-%d") if c.due_date else "",
            compute_contract_status(c),
        ])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    filename = f"PPIT_Contracts_Report_{datetime.now().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/audit-logs")
async def get_audit_logs(limit: int = 50, db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(desc(AuditLog.id)).limit(limit).all()
    return [
        {
            "id": l.id,
            "action": l.action,
            "module": l.module,
            "detail": l.detail,
            "user_name": l.user_name,
            "created_at": l.created_at.strftime("%Y-%m-%d %H:%M:%S"),
        }
        for l in logs
    ]


@app.get("/api/settings")
async def get_settings():
    return {
        "company_profile": get_company_profile(),
        "authority_matrix": get_authority_matrix(),
    }


@app.put("/api/settings/company")
async def update_company_settings(payload: dict, db: Session = Depends(get_db)):
    save_company_profile(payload)
    log_audit(db, "UPDATE_SETTINGS", "SETTINGS", "อัปเดตข้อมูลโปรไฟล์บริษัท")
    return {"message": "บันทึกข้อมูลบริษัทสำเร็จ", "company_profile": payload}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8082, reload=False)
