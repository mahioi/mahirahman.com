import type { Listing } from "@/types";
import FlipScoreRing from "./FlipScore";
import Image from "next/image";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3600000);
  if (h < 1) return "just now";
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function ListingCard({ listing }: { listing: Listing }) {
  return (
    <a
      href={listing.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden hover:border-wood-500/50 transition-all hover:shadow-lg hover:shadow-wood-500/10"
    >
      {/* Image */}
      <div className="relative h-48 bg-zinc-800 flex items-center justify-center">
        {listing.imageUrl ? (
          <Image
            src={listing.imageUrl}
            alt={listing.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            unoptimized
          />
        ) : (
          <span className="text-5xl opacity-30">🪑</span>
        )}
        {/* Source badge */}
        <span className="absolute top-2 right-2 text-xs bg-zinc-950/80 text-zinc-400 px-2 py-0.5 rounded-full backdrop-blur">
          {listing.source === "mock" ? "Demo" : "Craigslist"}
        </span>
        {/* Category badge */}
        <span className="absolute bottom-2 left-2 text-xs bg-zinc-950/80 text-zinc-300 px-2 py-0.5 rounded-full backdrop-blur">
          {listing.category}
        </span>
      </div>

      {/* Body */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <h3 className="font-semibold text-zinc-100 line-clamp-2 leading-snug group-hover:text-wood-400 transition-colors">
          {listing.title}
        </h3>

        <div className="flex items-center justify-between">
          <span className="text-lg font-bold text-wood-400">
            {listing.price !== null ? `$${listing.price}` : "Ask"}
          </span>
          <FlipScoreRing score={listing.flipScore} size="sm" />
        </div>

        <div className="flex items-center justify-between text-xs text-zinc-500 mt-auto pt-2 border-t border-zinc-800">
          <span className="flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {listing.location}
          </span>
          <span>{timeAgo(listing.postedDate)}</span>
        </div>
      </div>
    </a>
  );
}
