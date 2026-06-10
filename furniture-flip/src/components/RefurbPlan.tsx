"use client";
import { useState } from "react";
import type { FurnitureAnalysis, RefurbOption } from "@/types";

const DIFFICULTY_COLOR: Record<RefurbOption["difficulty"], string> = {
  Beginner: "text-emerald-400 bg-emerald-400/10",
  Intermediate: "text-yellow-400 bg-yellow-400/10",
  Advanced: "text-red-400 bg-red-400/10",
};

function OptionCard({
  option,
  index,
  isTop,
  isOpen,
  onToggle,
}: {
  option: RefurbOption;
  index: number;
  isTop: boolean;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const profit =
    (option.estimatedResaleValue.low + option.estimatedResaleValue.high) / 2 -
    (option.estimatedCost.low + option.estimatedCost.high) / 2;

  return (
    <div
      className={`rounded-xl border transition-all ${
        isTop
          ? "border-wood-500/60 bg-wood-500/5"
          : "border-zinc-700 bg-zinc-900"
      }`}
    >
      <button
        onClick={onToggle}
        className="w-full p-4 text-left flex items-start gap-3"
      >
        <span className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-bold text-zinc-400 flex-shrink-0 mt-0.5">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <h3 className="font-semibold text-zinc-100">{option.name}</h3>
            {isTop && (
              <span className="text-xs bg-wood-500/20 text-wood-400 border border-wood-500/30 px-2 py-0.5 rounded-full font-medium">
                Best Pick
              </span>
            )}
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                DIFFICULTY_COLOR[option.difficulty]
              }`}
            >
              {option.difficulty}
            </span>
          </div>
          <p className="text-sm text-zinc-400 line-clamp-2">{option.description}</p>
          <div className="flex flex-wrap gap-4 mt-2 text-sm">
            <span className="text-zinc-400">
              Cost:{" "}
              <span className="text-red-400 font-medium">
                ${option.estimatedCost.low}–${option.estimatedCost.high}
              </span>
            </span>
            <span className="text-zinc-400">
              Resale:{" "}
              <span className="text-emerald-400 font-medium">
                ${option.estimatedResaleValue.low}–${option.estimatedResaleValue.high}
              </span>
            </span>
            <span className="text-zinc-400">
              Est. profit:{" "}
              <span className={profit >= 0 ? "text-emerald-400 font-medium" : "text-red-400 font-medium"}>
                ${Math.round(profit)}
              </span>
            </span>
            <span className="text-zinc-400">
              Time: <span className="text-zinc-300">{option.timeRequired}</span>
            </span>
          </div>
        </div>
        <svg
          className={`w-5 h-5 text-zinc-500 flex-shrink-0 mt-1 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 border-t border-zinc-800 pt-4 space-y-4">
          {/* Materials */}
          <div>
            <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
              Materials Needed
            </h4>
            <div className="flex flex-wrap gap-2">
              {option.materialsNeeded.map((m) => (
                <span
                  key={m}
                  className="text-xs bg-zinc-800 text-zinc-300 px-2 py-1 rounded-md"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>

          {/* Steps */}
          <div>
            <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
              Step-by-Step Plan
            </h4>
            <ol className="space-y-3">
              {option.steps.map((s) => (
                <li key={s.step} className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-wood-500/20 text-wood-400 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    {s.step}
                  </span>
                  <div>
                    <p className="font-medium text-zinc-200 text-sm">{s.title}</p>
                    <p className="text-sm text-zinc-400 mt-0.5">{s.description}</p>
                    {s.tips.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {s.tips.map((tip, i) => (
                          <li key={i} className="text-xs text-zinc-500 flex items-start gap-1">
                            <span className="text-wood-500 mt-0.5">›</span> {tip}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RefurbPlan({ analysis }: { analysis: FurnitureAnalysis }) {
  const [openIndex, setOpenIndex] = useState<number | null>(analysis.topPickIndex);

  return (
    <div className="space-y-6">
      {/* Furniture overview */}
      <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-5">
        <h2 className="text-lg font-bold text-zinc-100 mb-3">Furniture Analysis</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Type</p>
            <p className="font-medium text-zinc-200">{analysis.furnitureType}</p>
          </div>
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Era</p>
            <p className="font-medium text-zinc-200">{analysis.estimatedEra}</p>
          </div>
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Material</p>
            <p className="font-medium text-zinc-200">{analysis.primaryMaterial}</p>
          </div>
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Condition</p>
            <p className="font-medium text-zinc-200">{analysis.condition}</p>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t border-zinc-800">
          <p className="text-xs text-zinc-500">
            Current estimated value:{" "}
            <span className="text-wood-400 font-semibold">
              ${analysis.currentEstimatedValue.low}–${analysis.currentEstimatedValue.high}
            </span>
          </p>
        </div>
      </div>

      {/* Options */}
      <div>
        <h2 className="text-lg font-bold text-zinc-100 mb-3">
          {analysis.options.length} Refurbishing Options
        </h2>
        <div className="space-y-3">
          {analysis.options.map((opt, i) => (
            <OptionCard
              key={i}
              option={opt}
              index={i}
              isTop={i === analysis.topPickIndex}
              isOpen={openIndex === i}
              onToggle={() => setOpenIndex(openIndex === i ? null : i)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
