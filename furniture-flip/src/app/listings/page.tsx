"use client";
import { useState, useEffect, useCallback } from "react";
import type { Listing } from "@/types";
import ListingCard from "@/components/ListingCard";
import { CITIES } from "@/lib/scrapers";

const CITIES_LIST = Object.entries(CITIES);

type SortKey = "flipScore" | "price_asc" | "price_desc" | "newest";
type FilterLabel = "all" | "Hot Deal" | "Good Flip" | "Fair" | "Skip";

export default function ListingsPage() {
  const [city, setCity] = useState("newyork");
  const [query, setQuery] = useState("furniture");
  const [maxPrice, setMaxPrice] = useState("");
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("flipScore");
  const [filterLabel, setFilterLabel] = useState<FilterLabel>("all");
  const [hasFetched, setHasFetched] = useState(false);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ city, query });
      if (maxPrice) params.set("maxPrice", maxPrice);
      const res = await fetch(`/api/scrape?${params.toString()}`);
      if (!res.ok) throw new Error("Request failed");
      const data = await res.json();
      setListings(data.listings ?? []);
      setHasFetched(true);
    } catch {
      setError("Could not fetch listings. Showing demo data.");
      // Try again without maxPrice to get mock data
      try {
        const res = await fetch(`/api/scrape?city=${city}&query=${query}`);
        const data = await res.json();
        setListings(data.listings ?? []);
        setHasFetched(true);
      } catch {
        setListings([]);
      }
    } finally {
      setLoading(false);
    }
  }, [city, query, maxPrice]);

  useEffect(() => {
    fetchListings();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const displayed = listings
    .filter((l) => filterLabel === "all" || l.flipScore.label === filterLabel)
    .sort((a, b) => {
      if (sortKey === "flipScore") return b.flipScore.total - a.flipScore.total;
      if (sortKey === "price_asc") return (a.price ?? 99999) - (b.price ?? 99999);
      if (sortKey === "price_desc") return (b.price ?? 0) - (a.price ?? 0);
      return new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime();
    });

  const labelCounts: Record<string, number> = {
    all: listings.length,
    "Hot Deal": listings.filter((l) => l.flipScore.label === "Hot Deal").length,
    "Good Flip": listings.filter((l) => l.flipScore.label === "Good Flip").length,
    Fair: listings.filter((l) => l.flipScore.label === "Fair").length,
    Skip: listings.filter((l) => l.flipScore.label === "Skip").length,
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-zinc-100">Browse Listings</h1>

      {/* Search controls */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="col-span-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-wood-500"
          >
            {CITIES_LIST.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchListings()}
            placeholder="Search (e.g. dresser, table…)"
            className="col-span-1 sm:col-span-2 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-wood-500"
          />
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max price ($)"
            className="col-span-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-wood-500"
          />
        </div>
        <button
          onClick={fetchListings}
          disabled={loading}
          className="w-full sm:w-auto px-6 py-2.5 bg-wood-500 hover:bg-wood-400 disabled:bg-zinc-700 disabled:text-zinc-500 text-white rounded-lg font-semibold text-sm transition-colors"
        >
          {loading ? "Searching…" : "Search Listings"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-yellow-400/10 border border-yellow-400/30 text-yellow-300 text-sm px-4 py-3">
          {error}
        </div>
      )}

      {/* Filter / sort bar */}
      {hasFetched && listings.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "Hot Deal", "Good Flip", "Fair", "Skip"] as FilterLabel[]).map((lbl) => (
              <button
                key={lbl}
                onClick={() => setFilterLabel(lbl)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  filterLabel === lbl
                    ? "bg-wood-500 text-white"
                    : "bg-zinc-800 text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {lbl === "all" ? "All" : lbl} ({labelCounts[lbl]})
              </button>
            ))}
          </div>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-300 focus:outline-none"
          >
            <option value="flipScore">Sort: Flip Score</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
            <option value="newest">Sort: Newest</option>
          </select>
        </div>
      )}

      {/* Grid */}
      {loading && (
        <div className="text-center py-20 text-zinc-500">
          <div className="inline-block w-8 h-8 border-2 border-wood-500 border-t-transparent rounded-full animate-spin mb-3" />
          <p>Fetching listings…</p>
        </div>
      )}

      {!loading && hasFetched && displayed.length === 0 && (
        <div className="text-center py-20 text-zinc-500">
          <p className="text-4xl mb-3">🪑</p>
          <p>No listings found. Try a different search.</p>
        </div>
      )}

      {!loading && displayed.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {displayed.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      )}

      {!loading && !hasFetched && (
        <div className="text-center py-20 text-zinc-500">
          <p>Use the search above to find furniture listings.</p>
        </div>
      )}
    </div>
  );
}
