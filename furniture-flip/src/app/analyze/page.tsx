"use client";
import { useState, useRef, useCallback } from "react";
import type { FurnitureAnalysis } from "@/types";
import RefurbPlan from "@/components/RefurbPlan";
import Image from "next/image";

type State = "idle" | "loading" | "done" | "error";

export default function AnalyzePage() {
  const [state, setState] = useState<State>("idle");
  const [preview, setPreview] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [analysis, setAnalysis] = useState<FurnitureAnalysis | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileObj = useRef<File | null>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    fileObj.current = file;
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
    setState("idle");
    setAnalysis(null);
    setErrorMsg("");
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const analyze = async () => {
    if (!fileObj.current) return;
    setState("loading");
    setErrorMsg("");
    try {
      const form = new FormData();
      form.append("image", fileObj.current);
      if (notes.trim()) form.append("notes", notes.trim());

      const res = await fetch("/api/analyze", { method: "POST", body: form });
      const data = await res.json();

      if (!res.ok || data.error) throw new Error(data.error ?? "Analysis failed");

      setAnalysis(data.analysis);
      setState("done");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong");
      setState("error");
    }
  };

  const reset = () => {
    setState("idle");
    setPreview(null);
    setAnalysis(null);
    setNotes("");
    setErrorMsg("");
    fileObj.current = null;
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-zinc-100">Furniture Analyzer</h1>
        <p className="text-zinc-400 mt-1">
          Upload a photo of any furniture piece and get AI-powered refurbishing options, cost
          estimates, and step-by-step restoration plans.
        </p>
      </div>

      {/* Upload area */}
      {!preview && (
        <div
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
            dragging
              ? "border-wood-400 bg-wood-500/10"
              : "border-zinc-700 hover:border-wood-500 hover:bg-zinc-900"
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={onInputChange}
          />
          <div className="text-5xl mb-4">📷</div>
          <p className="font-semibold text-zinc-200 text-lg mb-1">Drop a photo here</p>
          <p className="text-sm text-zinc-500">
            or click to select from your device — camera supported on mobile
          </p>
          <p className="text-xs text-zinc-600 mt-2">JPEG, PNG, WebP · Max 5 MB</p>
        </div>
      )}

      {/* Preview & form */}
      {preview && (
        <div className="rounded-2xl border border-zinc-700 bg-zinc-900 overflow-hidden">
          <div className="relative h-72 bg-zinc-800">
            <Image src={preview} alt="Furniture preview" fill className="object-contain" />
            <button
              onClick={reset}
              className="absolute top-3 right-3 bg-zinc-950/80 hover:bg-zinc-800 text-zinc-400 rounded-lg p-1.5 backdrop-blur transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 uppercase tracking-wider mb-1.5">
                Additional notes (optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="E.g. 'I want a modern farmhouse look' or 'budget under $50'"
                rows={3}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-wood-500 resize-none"
              />
            </div>
            <button
              onClick={analyze}
              disabled={state === "loading"}
              className="w-full py-3 bg-wood-500 hover:bg-wood-400 disabled:bg-zinc-700 disabled:text-zinc-500 text-white rounded-xl font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {state === "loading" ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Analyzing with AI…
                </>
              ) : (
                <>✨ Analyze Furniture</>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Error */}
      {state === "error" && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3">
          <strong>Error:</strong> {errorMsg}
          {errorMsg.includes("ANTHROPIC_API_KEY") && (
            <p className="mt-1 text-xs text-red-400">
              Add your API key to a <code className="bg-red-500/20 px-1 rounded">.env.local</code> file
              in the <code className="bg-red-500/20 px-1 rounded">furniture-flip/</code> directory.
            </p>
          )}
        </div>
      )}

      {/* Results */}
      {state === "done" && analysis && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-zinc-100">Results</h2>
            <button
              onClick={reset}
              className="text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              ← Analyze another
            </button>
          </div>
          <RefurbPlan analysis={analysis} />
        </div>
      )}

      {/* Info banner */}
      {state === "idle" && !preview && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
            What you&apos;ll get
          </h2>
          <ul className="space-y-2 text-sm text-zinc-400">
            {[
              "Furniture type, era, and material identification",
              "3–5 refurbishing options (from quick paint to full restoration)",
              "Estimated cost range for each option",
              "Expected resale value and estimated profit",
              "Step-by-step plans with tips and materials list",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="text-wood-400 mt-0.5">✓</span> {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
