import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ShieldCheck, LogOut, LayoutDashboard, FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";

function NavItem({ to, icon: Icon, label, testid, active }) {
  return (
    <Link
      to={to}
      data-testid={testid}
      className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
        active ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/60"
      }`}
    >
      <Icon size={16} /> {label}
    </Link>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0b0f19]/80 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-6 py-3">
          <Link to="/dashboard" data-testid="nav-logo" className="flex items-center gap-2 font-display font-semibold">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-violet-500/15 text-violet-400 glow-ring">
              <ShieldCheck size={18} />
            </span>
            <span className="tracking-tight">Riskora</span>
            <span className="hidden sm:inline text-[11px] text-violet-300/70 ml-2 pl-2 border-l border-slate-700 font-normal tracking-wide">
              Secure Every Agreement.
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" testid="nav-dashboard" active={loc.pathname === "/dashboard"} />
            <NavItem to="/analyze" icon={FileSearch} label="New Analysis" testid="nav-analyze" active={loc.pathname === "/analyze"} />
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-sm text-slate-200" data-testid="nav-user-name">{user?.name}</span>
              <span className="text-[11px] text-slate-500 mono">{user?.email}</span>
            </div>
            <Button
              data-testid="nav-logout-btn"
              variant="ghost"
              size="sm"
              className="text-slate-300 hover:text-white"
              onClick={() => { logout(); nav("/login"); }}
            >
              <LogOut size={14} className="mr-1" /> Logout
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-6 py-8">{children}</main>
      <footer className="max-w-7xl mx-auto px-6 py-6 text-center text-xs text-slate-500">
        Riskora · AI-assisted contract review · Not a substitute for legal counsel.
      </footer>
    </div>
  );
}
