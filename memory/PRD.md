# RiskScan – AI-Powered Smart Contract Review

## Original Problem Statement
Build an AI-Powered Smart Contract Review and Risk Analysis application. Users upload PDF/DOCX/TXT or paste contract text, receive AI analysis (overall risk 0-100, per-category risks with 1-sentence explanations, missing clauses, contract summary, recommendations, PDF/JSON/TXT download).

## User Choices
- AI Models: Gemini 3 Flash, Claude Sonnet 4.5, GPT-5.2 (selectable)
- Auth: JWT-based custom auth
- LLM key: Emergent Universal Key
- Report formats: PDF, JSON, TXT
- Theme: dark professional

## Architecture
- Backend: FastAPI + Motor (MongoDB), JWT auth, emergentintegrations for LLM
- Frontend: React 19 + Tailwind + shadcn/ui + Recharts + framer motion
- Text extraction: pypdf, python-docx
- PDF report: reportlab

## Implemented (2026-02-04)
- JWT auth (register/login/me) with bcrypt
- Contract file upload (PDF/DOCX/TXT) + text extraction
- LLM analysis via 3 selectable models (Claude / GPT / Gemini)
- Structured risk output: overall %, 7 categories, 11 clauses, missing clauses, summary, recommendations
- Downloadable report as PDF, JSON, TXT
- Dashboard: history list, stats (total / avg / high-risk count), delete
- Results page: gauge chart, distribution bar chart, clause pie chart, category cards, missing clauses, summary, recommendations
- Dark professional UI, custom fonts (General Sans + IBM Plex Sans + JetBrains Mono)

## Test Credentials
See `/app/memory/test_credentials.md`

## Backlog / Next
- P1: Streaming analysis progress (SSE) for large contracts
- P1: Contract diff / re-analyze with different model side-by-side
- P2: Clause-level highlights in original contract text
- P2: Team workspace / share results
- P2: Redlining / suggested rewrites
