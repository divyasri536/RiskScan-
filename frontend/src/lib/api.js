import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("rs_token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export const RISK_COLORS = {
  veryLow: "#10B981",   // emerald-500 — safe & vibrant
  low: "#4ADE80",       // green-400 — fresh
  medium: "#F59E0B",    // amber-500 — richer than yellow
  high: "#F97316",      // orange-500 — energetic
  critical: "#F43F5E",  // rose-500 — bold, not harsh
};

export const RISK_GRADIENTS = {
  veryLow: "from-emerald-500/20 to-emerald-500/0",
  low: "from-green-400/20 to-green-400/0",
  medium: "from-amber-500/20 to-amber-500/0",
  high: "from-orange-500/20 to-orange-500/0",
  critical: "from-rose-500/20 to-rose-500/0",
};

export function riskGradient(score) {
  const s = Number(score) || 0;
  if (s <= 20) return RISK_GRADIENTS.veryLow;
  if (s <= 40) return RISK_GRADIENTS.low;
  if (s <= 60) return RISK_GRADIENTS.medium;
  if (s <= 80) return RISK_GRADIENTS.high;
  return RISK_GRADIENTS.critical;
}

export function riskColor(score) {
  const s = Number(score) || 0;
  if (s <= 20) return RISK_COLORS.veryLow;
  if (s <= 40) return RISK_COLORS.low;
  if (s <= 60) return RISK_COLORS.medium;
  if (s <= 80) return RISK_COLORS.high;
  return RISK_COLORS.critical;
}

export function riskLevel(score) {
  const s = Number(score) || 0;
  if (s <= 20) return "Very Low";
  if (s <= 40) return "Low";
  if (s <= 60) return "Medium";
  if (s <= 80) return "High";
  return "Critical";
}
