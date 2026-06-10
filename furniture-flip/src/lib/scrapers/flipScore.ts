import type { FlipScore } from "@/types";

// Average prices by category — used to gauge whether a price is a deal
const CATEGORY_AVG: Record<string, number> = {
  Sofa: 300,
  Dresser: 200,
  Table: 180,
  Chair: 120,
  Cabinet: 250,
  Shelving: 150,
  Bed: 220,
  Mirror: 100,
  Furniture: 200,
};

// Words that signal flip potential
const GOOD_KEYWORDS = [
  "solid wood",
  "oak",
  "walnut",
  "mahogany",
  "pine",
  "teak",
  "cherry",
  "maple",
  "cedar",
  "vintage",
  "antique",
  "mid-century",
  "mcm",
  "ethan allen",
  "pottery barn",
  "restoration hardware",
  "west elm",
  "dovetail",
  "handmade",
  "hand crafted",
  "farmhouse",
  "victorian",
  "colonial",
  "arts and crafts",
  "shaker",
  "french provincial",
  "moving sale",
  "estate sale",
  "needs refinishing",
  "needs work",
  "needs reupholstering",
  "scratched",
  "worn",
  "distressed",
];

const BAD_KEYWORDS = [
  "ikea",
  "particle board",
  "laminate",
  "pressboard",
  "broken",
  "missing parts",
  "water damaged",
  "pet damage",
  "severe damage",
  "mold",
  "smoke",
];

export function scoreFlip(
  title: string,
  price: number | null,
  category: string
): FlipScore {
  const t = title.toLowerCase();
  const avg = CATEGORY_AVG[category] ?? 200;

  // Price score: 0 = no price; higher = better deal relative to avg
  let priceScore = 50;
  if (price !== null) {
    const ratio = price / avg;
    if (ratio <= 0.2) priceScore = 95;
    else if (ratio <= 0.35) priceScore = 85;
    else if (ratio <= 0.5) priceScore = 75;
    else if (ratio <= 0.65) priceScore = 60;
    else if (ratio <= 0.8) priceScore = 50;
    else if (ratio <= 1.0) priceScore = 35;
    else priceScore = 15;
  }

  // Keyword score
  let keywordScore = 40;
  let goodHits = 0;
  let badHits = 0;
  for (const kw of GOOD_KEYWORDS) {
    if (t.includes(kw)) goodHits++;
  }
  for (const kw of BAD_KEYWORDS) {
    if (t.includes(kw)) badHits++;
  }
  keywordScore = Math.min(100, 40 + goodHits * 12 - badHits * 20);
  keywordScore = Math.max(0, keywordScore);

  // Category score — some categories flip better
  const CATEGORY_SCORE: Record<string, number> = {
    Dresser: 90,
    Cabinet: 85,
    Table: 80,
    Chair: 75,
    Bed: 70,
    Sofa: 60,
    Shelving: 65,
    Mirror: 55,
    Furniture: 50,
  };
  const categoryScore = CATEGORY_SCORE[category] ?? 50;

  const total = Math.round(priceScore * 0.45 + keywordScore * 0.35 + categoryScore * 0.2);

  let label: FlipScore["label"];
  if (total >= 75) label = "Hot Deal";
  else if (total >= 55) label = "Good Flip";
  else if (total >= 35) label = "Fair";
  else label = "Skip";

  const reasons: string[] = [];
  if (price !== null && price / avg < 0.5)
    reasons.push(`priced ${Math.round((1 - price / avg) * 100)}% below category average`);
  if (goodHits > 0) reasons.push(`${goodHits} strong flip keyword${goodHits > 1 ? "s" : ""}`);
  if (badHits > 0) reasons.push(`${badHits} concern${badHits > 1 ? "s" : ""} flagged`);
  const reasoning = reasons.length ? reasons.join("; ") : "standard listing";

  return { total, priceScore, keywordScore, categoryScore, label, reasoning };
}
