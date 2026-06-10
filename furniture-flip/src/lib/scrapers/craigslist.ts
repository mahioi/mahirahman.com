import * as cheerio from "cheerio";
import type { Listing } from "@/types";
import { scoreFlip } from "./flipScore";

const CITIES: Record<string, string> = {
  newyork: "New York, NY",
  losangeles: "Los Angeles, CA",
  chicago: "Chicago, IL",
  sfbay: "San Francisco Bay Area, CA",
  seattle: "Seattle, WA",
  miami: "Miami, FL",
  dallas: "Dallas, TX",
  denver: "Denver, CO",
  boston: "Boston, MA",
  atlanta: "Atlanta, GA",
  phoenix: "Phoenix, AZ",
  portland: "Portland, OR",
};

export { CITIES };

export async function scrapeCraigslist(
  city: string,
  query = "furniture",
  maxPrice?: number
): Promise<Listing[]> {
  const cityLabel = CITIES[city] ?? city;
  let url = `https://${city}.craigslist.org/search/fua?query=${encodeURIComponent(query)}&sort=date`;
  if (maxPrice) url += `&max_price=${maxPrice}`;

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
    "Cache-Control": "no-cache",
  };

  let html: string;
  try {
    const res = await fetch(url, { headers, next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    html = await res.text();
  } catch {
    return getMockListings(cityLabel, query);
  }

  const $ = cheerio.load(html);
  const listings: Listing[] = [];

  // Craigslist's current layout uses .cl-search-result or li[data-pid]
  const items = $("li.cl-search-result, li[data-pid]");

  if (items.length === 0) {
    // Possibly blocked or layout changed — return mock data
    return getMockListings(cityLabel, query);
  }

  items.each((_, el) => {
    const $el = $(el);

    const pid = $el.attr("data-pid") ?? String(Math.random());
    const titleEl = $el.find("a.cl-app-anchor, a.result-title");
    const title = titleEl.text().trim();
    const href = titleEl.attr("href") ?? "";
    const fullUrl = href.startsWith("http")
      ? href
      : `https://${city}.craigslist.org${href}`;

    const priceText = $el.find(".priceinfo, .result-price").first().text().trim();
    const price = priceText ? parseInt(priceText.replace(/[^0-9]/g, ""), 10) || null : null;

    const location =
      $el.find(".meta .separator + span, .result-hood").text().trim().replace(/[()]/g, "") ||
      cityLabel;

    const imgEl = $el.find("img");
    const imageUrl =
      imgEl.attr("src") ??
      imgEl.attr("data-src") ??
      null;

    const dateEl = $el.find("time");
    const postedDate = dateEl.attr("datetime") ?? new Date().toISOString();

    if (!title || !href) return;

    listings.push({
      id: pid,
      title,
      price,
      location,
      imageUrl: imageUrl ? normalizeImageUrl(imageUrl) : null,
      url: fullUrl,
      postedDate,
      source: "craigslist",
      category: detectCategory(title),
      flipScore: scoreFlip(title, price, detectCategory(title)),
    });
  });

  return listings.length > 0 ? listings : getMockListings(cityLabel, query);
}

function normalizeImageUrl(url: string): string {
  // Craigslist thumbnails are 50x50 — upgrade to 600x450
  return url.replace(/_50x50\./, "_600x450.");
}

function detectCategory(title: string): string {
  const t = title.toLowerCase();
  if (/sofa|couch|sectional/.test(t)) return "Sofa";
  if (/dresser|chest|drawer/.test(t)) return "Dresser";
  if (/dining|table|desk/.test(t)) return "Table";
  if (/chair|recliner|rocker/.test(t)) return "Chair";
  if (/cabinet|hutch|armoire|wardrobe/.test(t)) return "Cabinet";
  if (/bookcase|shelf|shelving/.test(t)) return "Shelving";
  if (/bed|headboard|frame/.test(t)) return "Bed";
  if (/mirror/.test(t)) return "Mirror";
  return "Furniture";
}

function getMockListings(city: string, query: string): Listing[] {
  const raw = [
    {
      title: "Solid Oak Dresser – 6 Drawers, Dovetail Joints",
      price: 85,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 2 * 3600000).toISOString(),
    },
    {
      title: "Mid-Century Modern Walnut Coffee Table",
      price: 120,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 5 * 3600000).toISOString(),
    },
    {
      title: "Vintage Ethan Allen Wingback Chair – needs reupholstering",
      price: 45,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 8 * 3600000).toISOString(),
    },
    {
      title: "Pottery Barn Dining Table – scratched top",
      price: 200,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 12 * 3600000).toISOString(),
    },
    {
      title: "Antique Pine Hutch / Cabinet – solid wood",
      price: 150,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 18 * 3600000).toISOString(),
    },
    {
      title: "IKEA Sofa – good condition, moving sale",
      price: 95,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 24 * 3600000).toISOString(),
    },
    {
      title: "Victorian Mahogany Bookcase – needs refinishing",
      price: 175,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 30 * 3600000).toISOString(),
    },
    {
      title: "Farmhouse Bench – solid wood, distressed paint",
      price: 40,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 36 * 3600000).toISOString(),
    },
    {
      title: "French Provincial Dresser – gold hardware",
      price: 110,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 42 * 3600000).toISOString(),
    },
    {
      title: "Industrial Pipe Shelving Unit – DIY, needs finish",
      price: 60,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 48 * 3600000).toISOString(),
    },
    {
      title: "Queen Bed Frame – solid wood, headboard included",
      price: 130,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 54 * 3600000).toISOString(),
    },
    {
      title: "Rattan Accent Chair – vintage boho",
      price: 55,
      location: city,
      imageUrl: null,
      postedDate: new Date(Date.now() - 60 * 3600000).toISOString(),
    },
  ]
    .filter((l) =>
      query === "furniture"
        ? true
        : l.title.toLowerCase().includes(query.toLowerCase())
    )
    .map((l, i) => ({
      ...l,
      id: `mock-${i}`,
      url: "#",
      source: "mock" as const,
      category: detectCategory(l.title),
      flipScore: scoreFlip(l.title, l.price, detectCategory(l.title)),
    }));

  return raw;
}
