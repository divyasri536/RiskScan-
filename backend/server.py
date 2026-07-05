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

app = FastAPI(title="Riskora – Smart Contract Review")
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
    model: str = "gemini"  # 'gemini' | 'claude' | 'gpt' — Gemini is fastest by default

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

SYSTEM_PROMPT = """You are a legal analyst. Read the contract and return ONLY a valid JSON object matching the schema. No markdown, no code fence, no commentary.

Rules:
- Never invent content not in the contract; say "not specified" when a clause is absent.
- Every explanation is ONE plain-English sentence, no legal jargon.
- Percentages are integers 0-100.
- Risk levels: "Very Low" 0-20, "Low" 21-40, "Medium" 41-60, "High" 61-80, "Critical" 81-100.
- Be concise. Summary <=10 bullets. Recommendations <=8.

Schema:
{
 "title":"5-8 word title",
 "overall_risk":0-100,
 "risk_level":"Very Low|Low|Medium|High|Critical",
 "categories":[
  {"name":"Financial Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Legal Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Compliance Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Operational Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Privacy Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Termination Risk","score":0-100,"explanation":"one sentence"},
  {"name":"Payment Risk","score":0-100,"explanation":"one sentence"}
 ],
 "clauses":[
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
 "missing_clauses":[{"name":"clause name","why_it_matters":"one sentence"}],
 "summary":["bullet1","..."],
 "recommendations":["actionable rec 1","..."]
}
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
    provider, model_name = MODEL_MAP.get(model_key, MODEL_MAP["gemini"])
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=SYSTEM_PROMPT,
    ).with_model(provider, model_name)

    # Truncate long contracts to keep latency low
    trimmed = contract_text[:35000]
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
RISK_HEX = {
    "Very Low": "#10B981",
    "Low": "#4ADE80",
    "Medium": "#F59E0B",
    "High": "#F97316",
    "Critical": "#F43F5E",
}

def _lvl_color(score: int):
    return colors.HexColor(RISK_HEX[risk_level_from(int(score))])

def build_pdf(doc: dict) -> bytes:
    buf = io.BytesIO()
    pdf = SimpleDocTemplate(
        buf, pagesize=letter,
        topMargin=0.55 * inch, bottomMargin=0.55 * inch,
        leftMargin=0.6 * inch, rightMargin=0.6 * inch,
        title=f"Riskora Report – {doc.get('title','Contract')}",
        author="Riskora",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], textColor=colors.HexColor("#0f172a"), fontSize=22, spaceAfter=4, leading=26)
    subtitle = ParagraphStyle("sub", parent=styles["BodyText"], textColor=colors.HexColor("#64748b"), fontSize=10, spaceAfter=14)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=colors.HexColor("#0f172a"), fontSize=13, spaceBefore=14, spaceAfter=6)
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=10, leading=14, textColor=colors.HexColor("#1e293b"))
    small = ParagraphStyle("small", parent=styles["BodyText"], fontSize=9, textColor=colors.HexColor("#64748b"))

    a = doc.get("analysis", {}) or {}
    overall = int(a.get("overall_risk", 0))
    lvl = a.get("risk_level", risk_level_from(overall))
    lvl_color = _lvl_color(overall)

    elems = []

    # Header block
    elems.append(Paragraph(f"Riskora Contract Risk Report", h1))
    elems.append(Paragraph(f"{doc.get('title','Untitled Contract')} · Model: {doc.get('model','')} · {doc.get('created_at','')[:19].replace('T',' ')}", subtitle))

    # Overall risk banner
    banner = Table(
        [[Paragraph(f"<b><font size=22 color='white'>{overall}%</font></b>", body),
          Paragraph(f"<font color='white' size=11>OVERALL CONTRACT RISK</font><br/>"
                    f"<font color='white' size=16><b>{lvl} Risk</b></font>", body)]],
        colWidths=[1.4*inch, 5.2*inch]
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1), lvl_color),
        ("VALIGN",(0,0),(-1,-1),"MIDDLE"),
        ("ALIGN",(0,0),(0,0),"CENTER"),
        ("LEFTPADDING",(0,0),(-1,-1),16),
        ("RIGHTPADDING",(0,0),(-1,-1),16),
        ("TOPPADDING",(0,0),(-1,-1),14),
        ("BOTTOMPADDING",(0,0),(-1,-1),14),
        ("ROUNDEDCORNERS",[8,8,8,8]),
    ]))
    elems.append(banner)
    elems.append(Spacer(1, 8))

    # Categories table with colored risk pill
    elems.append(Paragraph("Risk Categories", h2))
    data = [["Category", "Level", "Score", "Explanation"]]
    styles_rows = []
    for i, c in enumerate(a.get("categories", []), start=1):
        cs = int(c.get("score", 0))
        clvl = risk_level_from(cs)
        data.append([c.get("name",""), clvl, f"{cs}%", Paragraph(c.get("explanation",""), body)])
        styles_rows.append(("BACKGROUND",(1,i),(1,i), _lvl_color(cs)))
        styles_rows.append(("TEXTCOLOR",(1,i),(1,i), colors.white))
        styles_rows.append(("FONTSIZE",(1,i),(1,i), 8))
        styles_rows.append(("ALIGN",(1,i),(2,i), "CENTER"))
    t = Table(data, colWidths=[1.5*inch, 0.9*inch, 0.6*inch, 3.8*inch], repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR",(0,0),(-1,0), colors.white),
        ("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),
        ("FONTSIZE",(0,0),(-1,0),9),
        ("GRID",(0,0),(-1,-1),0.25,colors.HexColor("#cbd5e1")),
        ("FONTSIZE",(0,1),(-1,-1),9),
        ("VALIGN",(0,0),(-1,-1),"MIDDLE"),
        ("TOPPADDING",(0,0),(-1,-1),6),
        ("BOTTOMPADDING",(0,0),(-1,-1),6),
        ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white, colors.HexColor("#f8fafc")]),
    ] + styles_rows))
    elems.append(t)

    # Clauses detected / not detected
    elems.append(Paragraph("Detected Clauses", h2))
    cdata = [["Clause", "Present", "Score", "Note"]]
    cstyles = []
    for i, c in enumerate(a.get("clauses", []), start=1):
        present = "Yes" if c.get("present") else "No"
        cs = int(c.get("score", 0))
        cdata.append([c.get("name",""), present, f"{cs}%", Paragraph(c.get("explanation",""), body)])
        cstyles.append(("TEXTCOLOR",(1,i),(1,i), colors.HexColor("#059669") if c.get("present") else colors.HexColor("#e11d48")))
        cstyles.append(("FONTNAME",(1,i),(1,i),"Helvetica-Bold"))
    ct = Table(cdata, colWidths=[1.6*inch, 0.7*inch, 0.6*inch, 3.9*inch], repeatRows=1)
    ct.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR",(0,0),(-1,0), colors.white),
        ("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),
        ("FONTSIZE",(0,0),(-1,0),9),
        ("GRID",(0,0),(-1,-1),0.25,colors.HexColor("#cbd5e1")),
        ("FONTSIZE",(0,1),(-1,-1),9),
        ("VALIGN",(0,0),(-1,-1),"MIDDLE"),
        ("ALIGN",(1,1),(2,-1),"CENTER"),
        ("TOPPADDING",(0,0),(-1,-1),5),
        ("BOTTOMPADDING",(0,0),(-1,-1),5),
        ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white, colors.HexColor("#f8fafc")]),
    ] + cstyles))
    elems.append(ct)

    # Missing clauses
    missing = a.get("missing_clauses", []) or []
    elems.append(Paragraph("Missing Clauses", h2))
    if not missing:
        elems.append(Paragraph("No critical clauses appear to be missing.", small))
    else:
        for m in missing:
            elems.append(Paragraph(
                f"<font color='#e11d48'><b>• {m.get('name','')}</b></font> — {m.get('why_it_matters','')}", body))
            elems.append(Spacer(1, 3))

    # Summary
    elems.append(Paragraph("Contract Summary", h2))
    for b in a.get("summary", []) or []:
        elems.append(Paragraph(f"<font color='#7c3aed'>▸</font> {b}", body))
        elems.append(Spacer(1, 2))

    # Recommendations
    elems.append(Paragraph("Recommendations", h2))
    for r in a.get("recommendations", []) or []:
        elems.append(Paragraph(f"<font color='#10b981'>✓</font> {r}", body))
        elems.append(Spacer(1, 2))

    elems.append(Spacer(1, 16))
    elems.append(Paragraph(
        "Generated by Riskora · AI-assisted contract review · Not legal advice.",
        small))

    pdf.build(elems)
    return buf.getvalue()

def build_txt(doc: dict) -> str:
    a = doc.get("analysis", {}) or {}
    sep = "=" * 60
    thin = "-" * 60
    lines = []
    lines.append(sep)
    lines.append(f"  RISKORA CONTRACT RISK REPORT")
    lines.append(sep)
    lines.append(f"  Title       : {doc.get('title','Untitled Contract')}")
    lines.append(f"  Model       : {doc.get('model','')}")
    lines.append(f"  Generated   : {doc.get('created_at','')[:19].replace('T',' ')}")
    lines.append(thin)
    lines.append(f"  OVERALL RISK: {a.get('overall_risk',0)}%  [{a.get('risk_level','')} Risk]")
    lines.append(sep)
    lines.append("")

    lines.append("RISK CATEGORIES")
    lines.append(thin)
    for c in a.get("categories", []) or []:
        cs = int(c.get("score", 0))
        lines.append(f"  {c.get('name','').ljust(20)}  {str(cs)+'%':>5}   [{risk_level_from(cs)}]")
        lines.append(f"    → {c.get('explanation','')}")
        lines.append("")

    lines.append("DETECTED CLAUSES")
    lines.append(thin)
    for c in a.get("clauses", []) or []:
        mark = "[+]" if c.get("present") else "[-]"
        lines.append(f"  {mark} {c.get('name','').ljust(22)} {str(c.get('score',0))+'%':>5}")
        lines.append(f"      {c.get('explanation','')}")
    lines.append("")

    missing = a.get("missing_clauses", []) or []
    lines.append("MISSING CLAUSES")
    lines.append(thin)
    if not missing:
        lines.append("  None detected.")
    for m in missing:
        lines.append(f"  ! {m.get('name','')}")
        lines.append(f"      {m.get('why_it_matters','')}")
    lines.append("")

    lines.append("CONTRACT SUMMARY")
    lines.append(thin)
    for b in a.get("summary", []) or []:
        lines.append(f"  • {b}")
    lines.append("")

    lines.append("RECOMMENDATIONS")
    lines.append(thin)
    for r in a.get("recommendations", []) or []:
        lines.append(f"  ✓ {r}")
    lines.append("")
    lines.append(sep)
    lines.append("  Generated by Riskora · Not legal advice.")
    lines.append(sep)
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
    return {"service": "riskora", "status": "ok"}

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
