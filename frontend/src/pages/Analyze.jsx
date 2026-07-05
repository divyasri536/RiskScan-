import React, { useRef, useState } from "react";
import Layout from "@/components/Layout";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { UploadCloud, FileText, Sparkles, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const MODELS = [
  { value: "gemini", label: "Gemini 3 Flash", hint: "Fastest · ~10-15s" },
  { value: "claude", label: "Claude Sonnet 4.5", hint: "Deepest legal reasoning" },
  { value: "gpt", label: "GPT-5.2", hint: "Balanced" },
];

export default function Analyze() {
  const nav = useNavigate();
  const [model, setModel] = useState("gemini");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [filename, setFilename] = useState("");
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const inputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    const okExt = /\.(pdf|docx|txt)$/i.test(file.name);
    if (!okExt) return toast.error("Only PDF, DOCX or TXT");
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post("/contracts/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setText(data.text);
      setFilename(data.filename);
      if (!title) setTitle(data.filename.replace(/\.[^.]+$/, ""));
      toast.success("File processed");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Upload failed");
    } finally { setUploading(false); }
  };

  const onDrop = (e) => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0]); };

  const analyze = async () => {
    if (text.trim().length < 50) return toast.error("Please provide more contract text.");
    setAnalyzing(true);
    try {
      const { data } = await api.post("/contracts/analyze", { text, title, model });
      toast.success("Analysis ready");
      nav(`/results/${data.id}`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Analysis failed");
    } finally { setAnalyzing(false); }
  };

  return (
    <Layout>
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[0.2em] text-violet-400 mb-2">New analysis</div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight">Analyze a contract</h1>
        <p className="text-slate-400 mt-2">Upload a file or paste text — get a plain-English risk report.</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="card-elev p-6">
            <Tabs defaultValue="upload">
              <TabsList className="bg-slate-900/60 border border-slate-800">
                <TabsTrigger data-testid="tab-upload" value="upload">Upload File</TabsTrigger>
                <TabsTrigger data-testid="tab-paste" value="paste">Paste Text</TabsTrigger>
              </TabsList>

              <TabsContent value="upload" className="mt-6">
                <div
                  data-testid="upload-zone"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={onDrop}
                  className="upload-zone rounded-xl p-12 text-center cursor-pointer"
                >
                  {uploading ? (
                    <div className="flex items-center justify-center gap-2 text-violet-400"><Loader2 className="animate-spin" size={18} /> Reading file…</div>
                  ) : (
                    <>
                      <div className="mx-auto w-12 h-12 rounded-lg bg-violet-500/10 text-violet-400 flex items-center justify-center mb-4">
                        <UploadCloud size={22} />
                      </div>
                      <div className="font-display text-lg">Drop your contract here</div>
                      <div className="text-sm text-slate-400 mt-1">PDF · DOCX · TXT · up to 8 MB</div>
                    </>
                  )}
                  <input
                    ref={inputRef}
                    data-testid="file-input"
                    type="file"
                    accept=".pdf,.docx,.txt"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </div>
                {filename && (
                  <div className="mt-4 flex items-center justify-between px-4 py-3 rounded-md bg-slate-800/50 border border-slate-800" data-testid="uploaded-file-row">
                    <div className="flex items-center gap-2 text-sm">
                      <FileText size={16} className="text-violet-400" />
                      <span>{filename}</span>
                      <span className="text-xs text-slate-500 mono">{text.length.toLocaleString()} chars</span>
                    </div>
                    <button
                      data-testid="clear-file-btn"
                      className="text-slate-400 hover:text-red-400"
                      onClick={() => { setFilename(""); setText(""); }}
                    ><X size={16} /></button>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="paste" className="mt-6">
                <Textarea
                  data-testid="paste-textarea"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Paste the full contract text here…"
                  className="min-h-[280px] bg-slate-900/60 border-slate-800 text-slate-100 placeholder:text-slate-500 mono text-sm"
                />
                <div className="mt-2 text-xs text-slate-500 mono text-right">{text.length.toLocaleString()} characters</div>
              </TabsContent>
            </Tabs>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <div className="card-elev p-6 space-y-5">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-2">Configuration</div>
              <Label htmlFor="title" className="text-sm">Title (optional)</Label>
              <Input id="title" data-testid="title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Vendor MSA – Acme Corp" className="mt-1" />
            </div>

            <div>
              <Label className="text-sm">AI Model</Label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger data-testid="model-select" className="mt-1 bg-slate-900/60 border-slate-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-slate-900 border-slate-800 text-slate-100">
                  {MODELS.map((m) => (
                    <SelectItem key={m.value} value={m.value} data-testid={`model-option-${m.value}`}>
                      <div className="flex flex-col">
                        <span>{m.label}</span>
                        <span className="text-xs text-slate-400">{m.hint}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              data-testid="analyze-btn"
              onClick={analyze}
              disabled={analyzing || text.trim().length < 50}
              className="w-full bg-violet-500 hover:bg-violet-400 text-white font-medium"
            >
              {analyzing ? (<><Loader2 size={16} className="mr-2 animate-spin" /> Analyzing…</>) : (<><Sparkles size={16} className="mr-2" /> Analyze Contract</>)}
            </Button>
            <p className="text-[11px] text-slate-500">
              Gemini 3 Flash typically finishes in 10–20 seconds. Contracts up to 35,000 characters are analyzed in full.
            </p>
          </div>

          <div className="card-elev p-6">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-3">What you get</div>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>• Overall risk score (0–100) with level</li>
              <li>• 7 category risks with 1-sentence reason</li>
              <li>• 11 clause detections + missing clauses</li>
              <li>• Summary and recommendations</li>
              <li>• Downloadable PDF · JSON · TXT report</li>
            </ul>
          </div>
        </div>
      </div>
    </Layout>
  );
}
