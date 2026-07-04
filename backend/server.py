from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Header
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import re
import json
import logging
import uuid
import bcrypt
import jwt as pyjwt
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional
from datetime import datetime, timezone, timedelta

from emergentintegrations.llm.chat import LlmChat, UserMessage

# PDF/DOCX parsing
from pypdf import PdfReader
from docx import Document as DocxDocument

# PDF report generation
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = os.environ.get("JWT_ALG", "HS256")
JWT_EXP_HOURS = int(os.environ.get("JWT_EXP_HOURS", "168"))
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="RiskScan – Smart Contract Review")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("riskscan")

# ---------- Models ----------
class UserRegister(BaseModel):
    name: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr

class AnalyzeRequest(BaseModel):
    text: Optional[str] = None
    title: Optional[str] = None
    model: str = "claude"  # 'claude' | 'gpt' | 'gemini'

class ContractSummary(BaseModel):
    id: str
    title: str
    model: str
    overall_risk: int
    risk_level: str
    created_at: str

# ---------- Auth utils ----------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def check_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXP_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Missing token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except pyjwt.PyJWTError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

# ---------- Text extraction ----------
def extract_text_from_bytes(filename: str, data: bytes) -> str:
    name = (filename or "").lower()
    if name.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(data))
        return "\n".join((p.extract_text() or "") for p in reader.pages).strip()
    if name.endswith(".docx"):
        doc = DocxDocument(io.BytesIO(data))
        return "\n".join(p.text for p in doc.paragraphs).strip()
    if name.endswith(".txt"):
        return data.decode("utf-8", errors="ignore").strip()
    raise HTTPException(400, "Unsupported file type. Use PDF, DOCX, or TXT.")

# ---------- LLM ----------
MODEL_MAP = {
    "claude": ("anthropic", "claude-sonnet-4-5-20250929"),
    "gpt": ("openai", "gpt-5.2"),
    "gemini": ("gemini", "gemini-3-flash-preview"),
}

SYSTEM_PROMPT = """You are a senior legal analyst that reviews contracts and returns ONLY a valid JSON object.
Analyze the contract holistically and produce a structured risk assessment.

Rules:
- Never invent content not present in the contract.
- If information is missing or ambiguous, state so clearly instead of assuming.
- Every explanation must be ONE sentence, plain English, no legal jargon, understandable by non-lawyers.
- Percentages are integers between 0 and 100.
- Risk levels use: "Very Low", "Low", "Medium", "High", "Critical" based on 0-20, 21-40, 41-60, 61-80, 81-100.

Return EXACTLY this JSON schema (no markdown, no code fence):
{
  "title": "short contract title (5-8 words)",
  "overall_risk": 0-100,
  "risk_level": "Very Low|Low|Medium|High|Critical",
  "categories": [
     {"name":"Financial Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Legal Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Compliance Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Operational Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Privacy Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Termination Risk","score":0-100,"explanation":"one sentence"},
     {"name":"Payment Risk","score":0-100,"explanation":"one sentence"}
  ],
  "clauses": [
     {"name":"Payment Terms","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Confidentiality","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Termination","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Liability","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Warranty","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Governing Law","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Force Majeure","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Arbitration","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Intellectual Property","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Data Protection","present":true|false,"score":0-100,"explanation":"one sentence"},
     {"name":"Indemnification","present":true|false,"score":0-100,"explanation":"one sentence"}
  ],
  "missing_clauses": [
     {"name":"clause name","why_it_matters":"one plain-english sentence"}
  ],
  "summary": ["bullet 1", "..."] ,
  "recommendations": ["actionable recommendation 1", "..."]
}
Summary must be at most 10 bullets. Recommendations should be practical and specific.
"""

def _extract_json(text: str) -> dict:
    text = text.strip()
    # strip code fences if present
    text = re.sub(r"^```(?:json)?", "", text).strip()
    text = re.sub(r"```$", "", text).strip()
    # find first {...} block
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON in LLM output")
    return json.loads(text[start:end + 1])

async def analyze_with_llm(contract_text: str, model_key: str, session_id: str) -> dict:
    provider, model_name = MODEL_MAP.get(model_key, MODEL_MAP["claude"])
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=SYSTEM_PROMPT,
    ).with_model(provider, model_name)

    # Truncate super long contracts to keep costs sane
    trimmed = contract_text[:60000]
    user_msg = UserMessage(text=f"Analyze this contract and return only the JSON per the schema.\n\nCONTRACT:\n{trimmed}")

    resp = await chat.send_message(user_msg)
    # resp may be string or object; normalize
    raw = resp if isinstance(resp, str) else getattr(resp, "text", str(resp))
    return _extract_json(raw)

def risk_level_from(score: int) -> str:
    if score <= 20: return "Very Low"
    if score <= 40: return "Low"
    if score <= 60: return "Medium"
    if score <= 80: return "High"
    return "Critical"

# ---------- Routes: Auth ----------
@api.post("/auth/register")
async def register(body: UserRegister):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "name": body.name.strip(),
        "email": body.email.lower(),
        "password": hash_password(body.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    return {"token": create_token(user_id), "user": {"id": user_id, "name": doc["name"], "email": doc["email"]}}

@api.post("/auth/login")
async def login(body: UserLogin):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not check_password(body.password, user["password"]):
        raise HTTPException(401, "Invalid credentials")
    return {"token": create_token(user["id"]), "user": {"id": user["id"], "name": user["name"], "email": user["email"]}}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return {"id": user["id"], "name": user["name"], "email": user["email"]}

# ---------- Routes: Contracts ----------
@api.post("/contracts/upload")
async def upload_contract(file: UploadFile = File(...), user=Depends(get_current_user)):
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 8MB)")
    text = extract_text_from_bytes(file.filename, data)
    if len(text.strip()) < 50:
        raise HTTPException(400, "Could not extract enough text from the file.")
    return {"text": text, "filename": file.filename}

@api.post("/contracts/analyze")
async def analyze_contract(body: AnalyzeRequest, user=Depends(get_current_user)):
    if not body.text or len(body.text.strip()) < 50:
        raise HTTPException(400, "Contract text is too short to analyze.")
    if body.model not in MODEL_MAP:
        raise HTTPException(400, "Invalid model")

    session_id = f"user:{user['id']}:{uuid.uuid4()}"
    try:
        result = await analyze_with_llm(body.text, body.model, session_id)
    except Exception as e:
        logger.exception("LLM analysis failed")
        raise HTTPException(500, f"AI analysis failed: {str(e)[:200]}")

    # Ensure risk_level matches score
    if "overall_risk" in result:
        result["risk_level"] = risk_level_from(int(result["overall_risk"]))

    contract_id = str(uuid.uuid4())
    title = (body.title or result.get("title") or "Untitled Contract").strip()[:120]
    doc = {
        "id": contract_id,
        "user_id": user["id"],
        "title": title,
        "model": body.model,
        "text": body.text[:200000],
        "analysis": result,
        "overall_risk": int(result.get("overall_risk", 0)),
        "risk_level": result.get("risk_level", "Medium"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.contracts.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/contracts")
async def list_contracts(user=Depends(get_current_user)):
    cursor = db.contracts.find(
        {"user_id": user["id"]},
        {"_id": 0, "text": 0, "analysis": 0},
    ).sort("created_at", -1)
    return await cursor.to_list(500)

@api.get("/contracts/{cid}")
async def get_contract(cid: str, user=Depends(get_current_user)):
    doc = await db.contracts.find_one({"id": cid, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    return doc

@api.delete("/contracts/{cid}")
async def delete_contract(cid: str, user=Depends(get_current_user)):
    res = await db.contracts.delete_one({"id": cid, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}

# ---------- Download report ----------
def build_pdf(doc: dict) -> bytes:
    buf = io.BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=letter, topMargin=0.6 * inch, bottomMargin=0.6 * inch)
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], textColor=colors.HexColor("#0f172a"), fontSize=20)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=colors.HexColor("#0f172a"), fontSize=14)
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=10, leading=14)
    elems = []
    a = doc.get("analysis", {})
    elems.append(Paragraph(f"RiskScan Report – {doc.get('title','Contract')}", h1))
    elems.append(Spacer(1, 10))
    elems.append(Paragraph(f"Overall Risk: <b>{a.get('overall_risk',0)}%</b> ({a.get('risk_level','')})", h2))
    elems.append(Paragraph(f"Model used: {doc.get('model','')}", body))
    elems.append(Paragraph(f"Generated: {doc.get('created_at','')}", body))
    elems.append(Spacer(1, 12))

    elems.append(Paragraph("Risk Categories", h2))
    data = [["Category", "Score", "Explanation"]]
    for c in a.get("categories", []):
        data.append([c.get("name",""), f"{c.get('score',0)}%", c.get("explanation","")])
    t = Table(data, colWidths=[1.6*inch, 0.7*inch, 4.2*inch])
    t.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,0),colors.HexColor("#1f2937")),
        ("TEXTCOLOR",(0,0),(-1,0),colors.white),
        ("GRID",(0,0),(-1,-1),0.25,colors.HexColor("#94a3b8")),
        ("FONTSIZE",(0,0),(-1,-1),9),
        ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white, colors.HexColor("#f1f5f9")]),
    ]))
    elems.append(t)
    elems.append(Spacer(1, 12))

    elems.append(Paragraph("Missing Clauses", h2))
    for m in a.get("missing_clauses", []):
        elems.append(Paragraph(f"<b>{m.get('name','')}</b> – {m.get('why_it_matters','')}", body))
    elems.append(Spacer(1, 12))

    elems.append(Paragraph("Summary", h2))
    for b in a.get("summary", []):
        elems.append(Paragraph(f"• {b}", body))
    elems.append(Spacer(1, 12))

    elems.append(Paragraph("Recommendations", h2))
    for r in a.get("recommendations", []):
        elems.append(Paragraph(f"• {r}", body))

    pdf.build(elems)
    return buf.getvalue()

def build_txt(doc: dict) -> str:
    a = doc.get("analysis", {})
    lines = []
    lines.append(f"RiskScan Report - {doc.get('title','Contract')}")
    lines.append(f"Overall Risk: {a.get('overall_risk',0)}% ({a.get('risk_level','')})")
    lines.append(f"Model: {doc.get('model','')}")
    lines.append(f"Generated: {doc.get('created_at','')}")
    lines.append("")
    lines.append("== Risk Categories ==")
    for c in a.get("categories", []):
        lines.append(f"- {c.get('name','')}: {c.get('score',0)}% - {c.get('explanation','')}")
    lines.append("")
    lines.append("== Missing Clauses ==")
    for m in a.get("missing_clauses", []):
        lines.append(f"- {m.get('name','')}: {m.get('why_it_matters','')}")
    lines.append("")
    lines.append("== Summary ==")
    for b in a.get("summary", []):
        lines.append(f"* {b}")
    lines.append("")
    lines.append("== Recommendations ==")
    for r in a.get("recommendations", []):
        lines.append(f"* {r}")
    return "\n".join(lines)

@api.get("/contracts/{cid}/download")
async def download_report(cid: str, fmt: str = "pdf", user=Depends(get_current_user)):
    doc = await db.contracts.find_one({"id": cid, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    fmt = fmt.lower()
    safe_title = re.sub(r"[^A-Za-z0-9_-]+", "_", doc.get("title","report"))[:60] or "report"

    if fmt == "pdf":
        data = build_pdf(doc)
        return StreamingResponse(
            io.BytesIO(data),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_title}.pdf"'},
        )
    if fmt == "json":
        data = json.dumps(doc, indent=2).encode()
        return StreamingResponse(
            io.BytesIO(data),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{safe_title}.json"'},
        )
    if fmt == "txt":
        data = build_txt(doc).encode()
        return StreamingResponse(
            io.BytesIO(data),
            media_type="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{safe_title}.txt"'},
        )
    raise HTTPException(400, "fmt must be pdf, json, or txt")

# ---------- Health ----------
@api.get("/")
async def root():
    return {"service": "riskscan", "status": "ok"}

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
