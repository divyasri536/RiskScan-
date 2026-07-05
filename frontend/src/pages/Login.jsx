import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ArrowRight, Eye, EyeOff } from "lucide-react";
import { Brand } from "@/components/Brand";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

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
        <Brand size="lg" showTagline={true} testidPrefix="login-hero-brand" />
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
              { k: "22+", v: "Clauses Detected" },
              { k: "12", v: "Risk Categories" },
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
          <div className="mb-2 flex justify-center" data-testid="login-app-header">
            <Brand size="md" showTagline={true} testidPrefix="login-app-header-brand" />
          </div>
          <div className="space-y-1 text-center">
            <div className="text-xs uppercase tracking-[0.2em] text-violet-400">Sign in</div>
            <h2 className="font-brand text-4xl sm:text-5xl font-bold">Welcome back</h2>
            <p className="text-sm text-slate-400">Access your contract intelligence workspace.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" data-testid="login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input id="password" data-testid="login-password-input" type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pr-10" />
              <button type="button" data-testid="login-pw-toggle" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-violet-400 transition-colors">
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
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
