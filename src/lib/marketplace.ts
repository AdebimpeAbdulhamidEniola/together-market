import type { Json, Tables } from "@/integrations/supabase/types";

export type Product = Tables<"products">;
export type Seller = Tables<"sellers">;
export type Offer = Tables<"supplier_offers">;
export type Coalition = Tables<"coalitions">;
export type Profile = Tables<"profiles">;
export type Membership = Tables<"coalition_members">;
export type Vote = Tables<"leader_votes">;
export type Contribution = Tables<"contributions">;
export type CollectiveOrder = Tables<"collective_orders">;

export type PriceTier = { minimum_quantity: number; unit_price_ngn: number };

export function parsePriceTiers(value: Json): PriceTier[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((tier) => {
    if (typeof tier !== "object" || tier === null || Array.isArray(tier)) return [];
    const min = tier.minimum_quantity;
    const price = tier.unit_price_ngn;
    if (typeof min !== "number" || typeof price !== "number") return [];
    return [{ minimum_quantity: min, unit_price_ngn: price }];
  }).sort((a, b) => a.minimum_quantity - b.minimum_quantity);
}

export function groupPriceAt(tiers: PriceTier[], quantity: number) {
  return tiers.filter((tier) => tier.minimum_quantity <= quantity).at(-1)?.unit_price_ngn;
}

export function getProductImage(key: string) {
  const images: Record<string, string> = {
    rice: "/src/assets/product-rice.jpg",
    beans: "/src/assets/product-beans.jpg",
    "palm-oil": "/src/assets/product-palm-oil.jpg",
    noodles: "/src/assets/product-noodles.jpg",
  };
  return images[key] ?? "";
}

export function formatNaira(amount: number) {
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
}

export type CoalitionView = Coalition & {
  product: Product | null;
  offer: Offer | null;
  seller: Seller | null;
  tiers: PriceTier[];
  unitGroupPrice: number | null;
  members: Array<Membership & { profile: Profile | null }>;
  votes: Array<Vote & { candidate: Profile | null }>;
  contributions: Array<Contribution & { profile: Profile | null }>;
  order: CollectiveOrder | null;
};