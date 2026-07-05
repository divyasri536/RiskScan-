import React, { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { api, riskColor, riskLevel, riskGradient, API } from "@/lib/api";
import RiskGauge from "@/components/RiskGauge";
import RiskBar from "@/components/RiskBar";
import ClausePie from "@/components/ClausePie";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, ArrowLeft, AlertTriangle, ListChecks, Lightbulb, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function Results() {
  const { id } = useParams();
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get(`/contracts/${id}`)
      .then((r) => { if (!cancelled) setDoc(r.data); })
      .catch(() => toast.error("Failed to load"))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const download = useCallback(async (fmt) => {
    setDownloading(true);
    const t = toast.loading(`Generating ${fmt.toUpperCase()} report…`);
    try {
      const token = localStorage.getItem("rs_token");
      const url = `${API}/contracts/${id}/download?fmt=${fmt}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        const err = await res.text().catch(() => "");
        throw new Error(err || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const safeTitle = (doc?.title || "report").replace(/[^A-Za-z0-9_-]+/g, "_") || "report";
      const filename = `${safeTitle}.${fmt}`;
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      }, 500);
      toast.success(`${fmt.toUpperCase()} downloaded`, { id: t });
    } catch (e) {
      toast.error(`Download failed: ${e.message || "unknown error"}`, { id: t });
    } finally {
      setDownloading(false);
    }
  }, [id, doc]);

  if (loading) return <Layout><div className="p-12 text-center text-slate-400" data-testid="results-loading">Loading analysis…</div></Layout>;
  if (!doc) return <Layout><div className="p-12 text-center" data-testid="results-not-found">Not found. <Link to="/dashboard" className="text-violet-400">Back</Link></div></Layout>;

  const a = doc.analysis || {};
  const cats = a.categories || [];
  const clauses = a.clauses || [];
  const missing = a.missing_clauses || [];

  return (
    <Layout>
      <div className="flex items-center justify-between gap-4 flex-wrap mb-8" data-testid="results-header">
        <div>
          <Link to="/dashboard" className="text-sm text-slate-400 hover:text-white inline-flex items-center gap-1" data-testid="back-to-dashboard">
            <ArrowLeft size={14} /> Back to dashboard
          </Link>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight mt-2">{doc.title}</h1>
          <div className="text-xs text-slate-500 mono mt-1">{new Date(doc.created_at).toLocaleString()} · Model: {doc.model}</div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-testid="download-menu-btn" disabled={downloading} className="bg-violet-500 hover:bg-violet-400 text-white font-medium">
              {downloading ? <Loader2 size={16} className="mr-1 animate-spin" /> : <Download size={16} className="mr-1" />}
              Download Report
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="bg-slate-900 border-slate-800 text-slate-100">
            <DropdownMenuItem data-testid="download-pdf" onSelect={(e) => { e.preventDefault(); download("pdf"); }}>
              <FileText size={14} className="mr-2 text-rose-400" /> PDF Document
            </DropdownMenuItem>
            <DropdownMenuItem data-testid="download-json" onSelect={(e) => { e.preventDefault(); download("json"); }}>
              <FileText size={14} className="mr-2 text-amber-400" /> JSON Data
            </DropdownMenuItem>
            <DropdownMenuItem data-testid="download-txt" onSelect={(e) => { e.preventDefault(); download("txt"); }}>
              <FileText size={14} className="mr-2 text-emerald-400" /> Plain Text
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Top Section: Gauge + Bar */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-4 card-elev p-6" data-testid="overall-risk-card">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-2">Overall Contract Risk</div>
          <RiskGauge score={a.overall_risk || 0} />
          <div className="text-center text-sm text-slate-400 mt-2">
            {(a.overall_risk || 0) >= 60 && <span className="inline-flex items-center gap-1 text-orange-400"><AlertTriangle size={14}/> Elevated concern</span>}
          </div>
        </div>
        <div className="lg:col-span-8 card-elev p-6" data-testid="risk-distribution-card">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Risk distribution</div>
              <h3 className="font-display text-xl">Per-category scores</h3>
            </div>
          </div>
          <RiskBar categories={cats} />
        </div>
      </div>

      {/* Category Cards — arranged as risk-tinted tiles with score ring */}
      <div className="mb-6">
        <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-3">Risk Categories</div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-10" data-testid="category-cards-grid">
        {cats.map((c) => {
          const color = riskColor(c.score);
          const grad = riskGradient(c.score);
          return (
            <div
              key={c.name}
              className={`relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br ${grad} bg-[#111827] p-5 transition-transform hover:-translate-y-0.5 hover:border-slate-700`}
              data-testid={`cat-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <div className="absolute top-0 left-0 right-0 h-[3px]" style={{ background: color }} />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-widest" style={{ color }}>{riskLevel(c.score)}</div>
                  <div className="font-display text-base mt-1 truncate">{c.name}</div>
                </div>
                <RingScore value={c.score} color={color} />
              </div>
              <p className="text-sm text-slate-400 mt-4 leading-relaxed">{c.explanation}</p>
            </div>
          );
        })}
      </div>

      {/* Middle: Clause pie + Missing clauses */}
      <div className="grid lg:grid-cols-12 gap-6 mb-10">
        <div className="lg:col-span-6 card-elev p-6" data-testid="clause-pie-card">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Clause risk map</div>
          <h3 className="font-display text-xl mb-3">Detected clauses</h3>
          <ClausePie clauses={clauses} />
        </div>
        <div className="lg:col-span-6 card-elev p-6" data-testid="missing-clauses-card">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Watchouts</div>
          <h3 className="font-display text-xl mb-3 flex items-center gap-2"><AlertTriangle size={18} className="text-orange-400" /> Missing clauses</h3>
          {missing.length === 0 ? (
            <div className="text-sm text-slate-400">No critical clauses appear to be missing.</div>
          ) : (
            <ul className="space-y-3">
              {missing.map((m, i) => (
                <li key={i} className="p-3 rounded-md bg-slate-900/60 border border-slate-800" data-testid={`missing-${i}`}>
                  <div className="font-medium text-slate-100">{m.name}</div>
                  <div className="text-sm text-slate-400 mt-1">{m.why_it_matters}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom: Summary + Recommendations */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 card-elev p-6" data-testid="summary-card">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Snapshot</div>
          <h3 className="font-display text-xl mb-3 flex items-center gap-2"><FileText size={18} className="text-violet-400" /> Contract Summary</h3>
          <ul className="space-y-2">
            {(a.summary || []).map((b, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-300" data-testid={`summary-${i}`}>
                <span className="text-violet-400 mono">›</span> {b}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-6 card-elev p-6" data-testid="recommendations-card">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Action items</div>
          <h3 className="font-display text-xl mb-3 flex items-center gap-2"><Lightbulb size={18} className="text-yellow-400" /> Recommendations</h3>
          <ul className="space-y-2">
            {(a.recommendations || []).map((r, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-300" data-testid={`rec-${i}`}>
                <ListChecks size={14} className="mt-0.5 text-green-400 shrink-0" /> {r}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Layout>
  );
}

function RingScore({ value = 0, color = "#8b5cf6" }) {
  const size = 52;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const dash = c - (v / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1e293b" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dash}
          style={{ transition: "stroke-dashoffset 700ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center mono text-xs font-semibold" style={{ color }}>
        {v}%
      </div>
    </div>
  );
}
