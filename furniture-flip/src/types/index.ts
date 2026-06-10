export interface Listing {
  id: string;
  title: string;
  price: number | null;
  location: string;
  imageUrl: string | null;
  url: string;
  postedDate: string;
  source: "craigslist" | "mock";
  category: string;
  flipScore: FlipScore;
}

export interface FlipScore {
  total: number; // 0–100
  priceScore: number;
  keywordScore: number;
  categoryScore: number;
  label: "Hot Deal" | "Good Flip" | "Fair" | "Skip";
  reasoning: string;
}

export interface RefurbOption {
  name: string;
  description: string;
  estimatedCost: { low: number; high: number };
  estimatedResaleValue: { low: number; high: number };
  estimatedROI: number;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  timeRequired: string;
  steps: RefurbStep[];
  materialsNeeded: string[];
}

export interface RefurbStep {
  step: number;
  title: string;
  description: string;
  tips: string[];
}

export interface FurnitureAnalysis {
  furnitureType: string;
  estimatedEra: string;
  primaryMaterial: string;
  condition: string;
  currentEstimatedValue: { low: number; high: number };
  options: RefurbOption[];
  topPickIndex: number;
}

export interface ScrapeParams {
  city: string;
  query?: string;
  maxPrice?: number;
  minPrice?: number;
}
