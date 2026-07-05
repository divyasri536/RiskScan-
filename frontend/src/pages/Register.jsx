import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ArrowRight } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) return toast.error("Password must be at least 6 characters");
    setBusy(true);
    try {
      await register(form.name, form.email, form.password);
      toast.success("Account created");
      nav("/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Sign up failed");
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
          <div className="text-xs uppercase tracking-[0.2em] text-violet-400 mb-3">Get started free</div>
          <h1 className="font-display text-4xl lg:text-5xl font-semibold leading-tight">
            Turn contracts into <br /> clarity.
          </h1>
          <p className="mt-5 text-slate-400 leading-relaxed">
            No credit card. Analyze your first contract in under a minute.
          </p>
        </div>
        <div className="text-xs text-slate-600">© {new Date().getFullYear()} Riskora</div>
      </div>

      <div className="flex items-center justify-center p-8">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5 fade-up" data-testid="register-form">
          <div className="flex items-center gap-2 mb-2" data-testid="register-app-header">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-violet-500/15 text-violet-400 glow-ring">
              <ShieldCheck size={16} />
            </span>
            <span className="font-display font-semibold text-lg tracking-tight">Riskora</span>
          </div>
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-[0.2em] text-violet-400">Create account</div>
            <h2 className="font-display text-3xl font-semibold">Start reviewing</h2>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" data-testid="register-name-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ada Lovelace" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" data-testid="register-email-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" data-testid="register-password-input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters" />
          </div>
          <Button data-testid="register-submit-btn" disabled={busy} className="w-full bg-violet-500 hover:bg-violet-400 text-white font-medium">
            {busy ? "Creating…" : (<>Create account <ArrowRight size={16} className="ml-1" /></>)}
          </Button>
          <p className="text-sm text-slate-400 text-center">
            Already have an account? <Link data-testid="link-to-login" to="/login" className="text-violet-400 hover:underline">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
