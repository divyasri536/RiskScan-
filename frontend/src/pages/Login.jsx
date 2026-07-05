import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ArrowRight } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      nav("/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Login failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#0b0f19] text-slate-100">
      <div className="hidden lg:flex flex-col justify-between p-12 grid-bg relative border-r border-slate-800">
        <div className="flex items-center gap-2 font-display font-semibold text-lg">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-violet-500/15 text-violet-400 glow-ring">
            <ShieldCheck size={18} />
          </span>
          Riskora
        </div>
        <div className="max-w-md">
          <div className="text-xs uppercase tracking-[0.2em] text-violet-400 mb-3">AI Contract Intelligence</div>
          <h1 className="font-display text-4xl lg:text-5xl font-semibold leading-tight">
            Read every clause. <br /> Miss no risk.
          </h1>
          <p className="mt-5 text-slate-400 text-base leading-relaxed">
            Upload a contract in PDF, DOCX or TXT and get a plain-English risk report in seconds — powered by Claude, GPT and Gemini.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4">
            {[
              { k: "0–100", v: "Risk Score" },
              { k: "11", v: "Clauses Detected" },
              { k: "7", v: "Risk Categories" },
            ].map((s) => (
              <div key={s.v} className="card-elev p-3">
                <div className="mono text-violet-400 text-lg">{s.k}</div>
                <div className="text-xs text-slate-500 uppercase tracking-wider">{s.v}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="text-xs text-slate-600">© {new Date().getFullYear()} Riskora · Not legal advice</div>
      </div>

      <div className="flex items-center justify-center p-8">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5 fade-up" data-testid="login-form">
          <div className="flex items-center gap-2 mb-2" data-testid="login-app-header">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-violet-500/15 text-violet-400 glow-ring">
              <ShieldCheck size={16} />
            </span>
            <span className="font-display font-semibold text-lg tracking-tight">Riskora</span>
          </div>
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-[0.2em] text-violet-400">Sign in</div>
            <h2 className="font-display text-3xl font-semibold">Welcome back</h2>
            <p className="text-sm text-slate-400">Access your contract intelligence workspace.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" data-testid="login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" data-testid="login-password-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>

          <Button data-testid="login-submit-btn" disabled={busy} className="w-full bg-violet-500 hover:bg-violet-400 text-white font-medium">
            {busy ? "Signing in…" : (<>Sign in <ArrowRight size={16} className="ml-1" /></>)}
          </Button>

          <p className="text-sm text-slate-400 text-center">
            No account? <Link data-testid="link-to-register" to="/register" className="text-violet-400 hover:underline">Create one</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
