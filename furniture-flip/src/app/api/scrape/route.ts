import { NextRequest, NextResponse } from "next/server";
import { scrapeCraigslist } from "@/lib/scrapers";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city") ?? "newyork";
  const query = searchParams.get("query") ?? "furniture";
  const maxPrice = searchParams.get("maxPrice")
    ? Number(searchParams.get("maxPrice"))
    : undefined;

  try {
    const listings = await scrapeCraigslist(city, query, maxPrice);
    return NextResponse.json({ listings, count: listings.length });
  } catch (err) {
    console.error("Scrape error:", err);
    return NextResponse.json({ error: "Failed to fetch listings" }, { status: 500 });
  }
}
