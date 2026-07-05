import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { api, riskColor, riskLevel, API } from "@/lib/api";
import RiskGauge from "@/components/RiskGauge";
import RiskBar from "@/components/RiskBar";
import ClausePie from "@/components/ClausePie";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, ArrowLeft, AlertTriangle, ListChecks, Lightbulb, FileText } from "lucide-react";
import { toast } from "sonner";

export default function Results() {
  const { id } = useParams();
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/contracts/${id}`)
      .then((r) => setDoc(r.data))
      .catch(() => toast.error("Failed to load"))
      .finally(() => setLoading(false));
  }, [id]);

  const download = async (fmt) => {
    const token = localStorage.getItem("rs_token");
    const url = `${API}/contracts/${id}/download?fmt=${fmt}`;
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${(doc?.title || "report").replace(/[^A-Za-z0-9_-]+/g, "_")}.${fmt}`;
      document.body.appendChild(link); link.click(); link.remove();
    } catch { toast.error("Download failed"); }
  };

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
            <Button data-testid="download-menu-btn" className="bg-violet-500 hover:bg-violet-400 text-white font-medium">
              <Download size={16} className="mr-1" /> Download Report
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="bg-slate-900 border-slate-800 text-slate-100">
            <DropdownMenuItem data-testid="download-pdf" onClick={() => download("pdf")}>PDF</DropdownMenuItem>
            <DropdownMenuItem data-testid="download-json" onClick={() => download("json")}>JSON</DropdownMenuItem>
            <DropdownMenuItem data-testid="download-txt" onClick={() => download("txt")}>Text</DropdownMenuItem>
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

      {/* Category Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-10" data-testid="category-cards-grid">
        {cats.map((c) => (
          <div key={c.name} className="card-elev p-5" data-testid={`cat-${c.name.toLowerCase().replace(/\s+/g, "-")}`}>
            <div className="flex items-center justify-between">
              <div className="text-sm text-slate-300">{c.name}</div>
              <div className="mono text-lg" style={{ color: riskColor(c.score) }}>{c.score}%</div>
            </div>
            <div className="mt-3 h-1.5 rounded bg-slate-800 overflow-hidden">
              <div className="h-full transition-all" style={{ width: `${c.score}%`, background: riskColor(c.score) }} />
            </div>
            <div className="text-[11px] uppercase tracking-widest text-slate-500 mt-1">{riskLevel(c.score)}</div>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">{c.explanation}</p>
          </div>
        ))}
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
