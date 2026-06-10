import Link from "next/link";
import { scrapeCraigslist } from "@/lib/scrapers";
import ListingCard from "@/components/ListingCard";
import type { Listing } from "@/types";

export const revalidate = 300;

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
      <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">{label}</p>
      <p className="text-2xl font-bold text-wood-400">{value}</p>
      {sub && <p className="text-xs text-zinc-500 mt-1">{sub}</p>}
    </div>
  );
}

export default async function Home() {
  let allListings: Listing[] = [];
  try {
    allListings = await scrapeCraigslist("newyork", "furniture");
  } catch {
    // silently fall back to empty — listings page handles this
  }

  const hot = allListings.filter((l) => l.flipScore.label === "Hot Deal").slice(0, 3);
  const goodFlips = allListings.filter((l) => l.flipScore.label === "Good Flip").slice(0, 3);
  const featured = [...hot, ...goodFlips].slice(0, 6);

  const avgFlipScore =
    allListings.length > 0
      ? Math.round(allListings.reduce((s, l) => s + l.flipScore.total, 0) / allListings.length)
      : 0;

  const hotCount = allListings.filter((l) => l.flipScore.label === "Hot Deal").length;
  const pricedListings = allListings.filter((l) => l.price !== null);
  const avgPrice =
    pricedListings.length > 0
      ? Math.round(pricedListings.reduce((s, l) => s + l.price!, 0) / pricedListings.length)
      : 0;

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="py-12 text-center space-y-5">
        <h1 className="text-4xl sm:text-5xl font-display font-bold leading-tight">
          Find Your Next <span className="text-wood-400">Furniture Flip</span>
        </h1>
        <p className="text-zinc-400 text-lg max-w-xl mx-auto">
          Scrape Craigslist for underpriced furniture, score each deal's flip potential, and get
          AI-powered refurbishing plans from a single photo.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/listings"
            className="px-6 py-3 bg-wood-500 hover:bg-wood-400 text-white rounded-xl font-semibold transition-colors"
          >
            Browse Listings
          </Link>
          <Link
            href="/analyze"
            className="px-6 py-3 border border-zinc-700 hover:border-wood-500 text-zinc-300 hover:text-wood-400 rounded-xl font-semibold transition-colors"
          >
            Analyze a Photo
          </Link>
        </div>
      </section>

      {/* Stats */}
      {allListings.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-zinc-500 uppercase tracking-wider mb-4">
            New York Snapshot
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard label="Listings Found" value={String(allListings.length)} sub="today" />
            <StatCard label="Hot Deals" value={String(hotCount)} sub="flip score ≥ 75" />
            <StatCard label="Avg Price" value={`$${avgPrice}`} sub="across all categories" />
            <StatCard label="Avg Flip Score" value={String(avgFlipScore)} sub="out of 100" />
          </div>
        </section>
      )}

      {/* Featured listings */}
      {featured.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-zinc-100">Top Flip Opportunities</h2>
            <Link
              href="/listings"
              className="text-sm text-wood-400 hover:text-wood-300 font-medium"
            >
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featured.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
        <h2 className="text-xl font-bold text-zinc-100 mb-6">How FlipFinder Works</h2>
        <div className="grid sm:grid-cols-3 gap-6">
          {[
            {
              icon: "🔍",
              title: "Scrape & Score",
              desc: "We pull live furniture listings from Craigslist and score each one's flip potential based on price, keywords, and category demand.",
            },
            {
              icon: "📸",
              title: "Photo Analyzer",
              desc: "Take a photo of any furniture piece and our AI identifies the material, era, and condition — then suggests refurbishing options with real cost estimates.",
            },
            {
              icon: "📋",
              title: "Step-by-Step Plan",
              desc: "Get a detailed, actionable restoration plan for each option — tools needed, materials list, difficulty level, time estimate, and expected ROI.",
            },
          ].map((f) => (
            <div key={f.title} className="space-y-2">
              <div className="text-3xl">{f.icon}</div>
              <h3 className="font-semibold text-zinc-100">{f.title}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
