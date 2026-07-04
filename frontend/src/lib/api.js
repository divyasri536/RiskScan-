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
  veryLow: "#22C55E",
  low: "#86EFAC",
  medium: "#FACC15",
  high: "#FB923C",
  critical: "#EF4444",
};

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
