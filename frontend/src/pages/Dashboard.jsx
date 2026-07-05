import React, { useEffect, useState } from "react";
import Layout from "@/components/Layout";
import { api, riskColor, riskLevel } from "@/lib/api";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Trash2, Plus, FileSearch, Sparkles } from "lucide-react";
import { toast } from "sonner";

export default function Dashboard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const nav = useNavigate();

  const load = async () => {
    try {
      const { data } = await api.get("/contracts");
      setItems(data);
    } catch { toast.error("Failed to load contracts"); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    if (!window.confirm("Delete this analysis?")) return;
    await api.delete(`/contracts/${id}`);
    setItems((xs) => xs.filter((x) => x.id !== id));
    toast.success("Deleted");
  };

  const avg = items.length ? Math.round(items.reduce((a, b) => a + (b.overall_risk || 0), 0) / items.length) : 0;
  const highRisk = items.filter((x) => (x.overall_risk || 0) > 60).length;

  return (
    <Layout>
      <div className="flex items-end justify-between mb-8 gap-4 flex-wrap">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-violet-400 mb-2">Workspace</div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight">Contract Dashboard</h1>
          <p className="text-slate-400 mt-2">Every contract, every risk, at a glance.</p>
        </div>
        <Button data-testid="new-analysis-btn" onClick={() => nav("/analyze")} className="bg-violet-500 hover:bg-violet-400 text-white font-medium">
          <Plus size={16} className="mr-1" /> New Analysis
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        <StatCard label="Contracts reviewed" value={items.length} accent="#38BDF8" testid="stat-total" />
        <StatCard label="Average risk" value={`${avg}%`} accent={riskColor(avg)} testid="stat-avg" />
        <StatCard label="High-risk contracts" value={highRisk} accent="#FB923C" testid="stat-high" />
      </div>

      <Card className="card-elev border-slate-800">
        <CardContent className="p-0">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
            <h3 className="font-display text-lg">Recent analyses</h3>
            <span className="text-xs text-slate-500 mono">{items.length} items</span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-slate-400" data-testid="dashboard-loading">Loading…</div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center" data-testid="dashboard-empty">
              <div className="w-14 h-14 mx-auto rounded-lg bg-violet-500/10 text-violet-400 flex items-center justify-center mb-4">
                <FileSearch size={22} />
              </div>
              <h4 className="font-display text-xl mb-1">No contracts yet</h4>
              <p className="text-slate-400 text-sm max-w-md mx-auto">Upload a PDF/DOCX/TXT or paste text to receive a plain-English risk report.</p>
              <Button data-testid="empty-start-btn" className="mt-5 bg-violet-500 hover:bg-violet-400 text-white" onClick={() => nav("/analyze")}>
                <Sparkles size={16} className="mr-1" /> Analyze your first contract
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {items.map((it) => (
                <li key={it.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-800/40 transition-colors" data-testid={`contract-row-${it.id}`}>
                  <Link to={`/results/${it.id}`} className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-10 rounded-full" style={{ background: riskColor(it.overall_risk) }} />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{it.title}</div>
                        <div className="text-xs text-slate-500 mono">{new Date(it.created_at).toLocaleString()} · {it.model}</div>
                      </div>
                    </div>
                  </Link>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="mono text-lg" style={{ color: riskColor(it.overall_risk) }}>{it.overall_risk}%</div>
                      <div className="text-[10px] uppercase tracking-widest text-slate-500">{riskLevel(it.overall_risk)}</div>
                    </div>
                    <Button data-testid={`delete-btn-${it.id}`} onClick={() => remove(it.id)} variant="ghost" size="icon" className="text-slate-400 hover:text-red-400">
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </Layout>
  );
}

function StatCard({ label, value, accent, testid }) {
  return (
    <div className="card-elev p-5" data-testid={testid}>
      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="mono text-3xl mt-2" style={{ color: accent }}>{value}</div>
    </div>
  );
}
