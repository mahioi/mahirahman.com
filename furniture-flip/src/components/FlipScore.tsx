"use client";
import type { FlipScore } from "@/types";

const LABEL_COLORS: Record<FlipScore["label"], string> = {
  "Hot Deal": "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
  "Good Flip": "text-blue-400 bg-blue-400/10 border-blue-400/30",
  Fair: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30",
  Skip: "text-zinc-500 bg-zinc-500/10 border-zinc-500/30",
};

const RING_COLORS: Record<FlipScore["label"], string> = {
  "Hot Deal": "#34d399",
  "Good Flip": "#60a5fa",
  Fair: "#facc15",
  Skip: "#71717a",
};

interface Props {
  score: FlipScore;
  size?: "sm" | "lg";
}

export default function FlipScoreRing({ score, size = "sm" }: Props) {
  const r = size === "lg" ? 42 : 26;
  const cx = r + 4;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (score.total / 100) * circumference;
  const dim = cx * 2;

  return (
    <div className="flex items-center gap-3">
      <div className="relative flex-shrink-0" style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} className="-rotate-90">
          <circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={size === "lg" ? 6 : 4}
          />
          <circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke={RING_COLORS[score.label]}
            strokeWidth={size === "lg" ? 6 : 4}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 1s ease-out" }}
          />
        </svg>
        <span
          className={`absolute inset-0 flex items-center justify-center font-bold ${
            size === "lg" ? "text-xl" : "text-xs"
          }`}
        >
          {score.total}
        </span>
      </div>
      <div>
        <span
          className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold border ${
            LABEL_COLORS[score.label]
          }`}
        >
          {score.label}
        </span>
        {size === "lg" && (
          <p className="text-xs text-zinc-500 mt-1 max-w-xs">{score.reasoning}</p>
        )}
      </div>
    </div>
  );
}
