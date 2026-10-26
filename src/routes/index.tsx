import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight, ArrowRight, Check, ChevronDown, Clock3, Crown, CreditCard, Landmark, Leaf, LogOut, MapPin,
  Menu, PackageCheck, ShieldCheck, ShoppingBasket, Smartphone, Sparkles, Users, Vote as VoteIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/lib/auth-context";
import {
  formatNaira, getMarketplaceOverview, getProductImage, groupPriceAt, parsePriceTiers,
  type Coalition, type Contribution, type Membership, type Offer, type Product,
  type Profile, type Seller,
} from "@/lib/marketplace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Together Market | Community buying, better prices" },
      { name: "description", content: "Discover local wholesale prices and join trusted community buying groups for everyday essentials." },
      { property: "og:title", content: "Together Market | Community buying, better prices" },
      { property: "og:description", content: "Discover local wholesale prices and join trusted community buying groups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MarketplacePage,
});

type PublicCoalition = Pick<Coalition,
  "id" | "title" | "community_name" | "product_id" | "supplier_offer_id" | "target_quantity" | "member_count" | "status" | "contribution_deadline" | "created_at"
> & { product: Product | null; offer: Offer | null; seller: Seller | null; tiers: ReturnType<typeof parsePriceTiers>; unitGroupPrice: number | null };

type CoalitionDetail = PublicCoalition & {
  leader_id: string | null;
  members: Array<Membership & { profile: Profile | null }>;
  votes: Array<{ id: string; candidate_id: string; voter_id: string; candidate: Profile | null }>;
  contributions: Array<Contribution & { profile: Profile | null }>;
  myContribution: Contribution | null;
  myVote: string | null;
  order: { status: string; total_amount_ngn: number; quantity_units: number; unit_price_ngn: number } | null;
};

async function loadCoalitionDetail(id: string, signedIn: boolean): Promise<CoalitionDetail> {
  const { data: coalition, error } = await supabase.from("coalitions").select("*").eq("id", id).single();
  if (error) throw error;
  const [productResult, offerResult] = await Promise.all([
    supabase.from("products").select("*").eq("id", coalition.product_id).single(),
    supabase.from("supplier_offers").select("*").eq("id", coalition.supplier_offer_id).single(),
  ]);
  if (productResult.error) throw productResult.error;
  if (offerResult.error) throw offerResult.error;
  const offer = offerResult.data;
  const [sellerResult, membershipResult, voteResult, contributionsResult, orderResult] = await Promise.all([
    supabase.from("sellers").select("*").eq("id", offer.seller_id).single(),
    signedIn ? supabase.from("coalition_members").select("*").eq("coalition_id", id) : Promise.resolve({ data: [], error: null }),
    signedIn ? supabase.from("leader_votes").select("*").eq("coalition_id", id) : Promise.resolve({ data: [], error: null }),
    signedIn ? supabase.from("contributions").select("*").eq("coalition_id", id) : Promise.resolve({ data: [], error: null }),
    signedIn ? supabase.from("collective_orders").select("status,total_amount_ngn,quantity_units,unit_price_ngn").eq("coalition_id", id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (sellerResult.error) throw sellerResult.error;
  for (const result of [membershipResult, voteResult, contributionsResult, orderResult]) {
    if (result.error) throw result.error;
  }
  const memberships = (membershipResult.data ?? []) as Membership[];
  const voteRows = (voteResult.data ?? []) as Array<{ id: string; candidate_id: string; voter_id: string }>;
  const contributions = (contributionsResult.data ?? []) as Contribution[];
  const userIds = [...new Set([...memberships.map((item) => item.user_id), ...voteRows.map((item) => item.candidate_id), ...contributions.map((item) => item.user_id)])];
  const profilesResult = signedIn && userIds.length
    ? await supabase.from("profiles").select("*").in("user_id", userIds)
    : { data: [], error: null };
  if (profilesResult.error) throw profilesResult.error;
  const profiles = (profilesResult.data ?? []) as Profile[];
  const memberProfiles = memberships.map((item) => ({ ...item, profile: profiles.find((p) => p.user_id === item.user_id) ?? null }));
  const tiers = parsePriceTiers(offer.price_tiers);
  const unitGroupPrice = groupPriceAt(tiers, coalition.target_quantity) ?? null;
  const authResult = signedIn ? await supabase.auth.getUser() : { data: { user: null } };
  const currentId = authResult.data.user?.id;
  return {
    ...coalition,
    leader_id: coalition.leader_id,
    product: productResult.data,
    offer,
    seller: sellerResult.data,
    tiers,
    unitGroupPrice,
    members: memberProfiles,
    votes: voteRows.map((vote) => ({ ...vote, candidate: profiles.find((p) => p.user_id === vote.candidate_id) ?? null })),
    contributions: contributions.map((item) => ({ ...item, profile: profiles.find((p) => p.user_id === item.user_id) ?? null })),
    myContribution: currentId ? contributions.find((item) => item.user_id === currentId) ?? null : null,
    myVote: currentId ? voteRows.find((vote) => vote.voter_id === currentId)?.candidate_id ?? null : null,
    order: (orderResult.data ?? null) as CoalitionDetail["order"],
  };
}

function MarketplacePage() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<PublicCoalition | null>(null);
  const [activeFilter, setActiveFilter] = useState("All essentials");
  const [myGroupsView, setMyGroupsView] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["marketplace-overview"],
    queryFn: getMarketplaceOverview,
    staleTime: 20_000,
  });
  const detailQuery = useQuery({
    queryKey: ["coalition-detail", selected?.id, user?.id],
    queryFn: () => loadCoalitionDetail(selected?.id ?? "", Boolean(user)),
    enabled: Boolean(selected) && !authLoading,
    staleTime: 0,
  });
  const myCoalitionIdsQuery = useQuery({
    queryKey: ["my-coalitions", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data: memberships, error: membershipsError } = await supabase.from("coalition_members").select("coalition_id").eq("user_id", user?.id ?? "");
      if (membershipsError) throw membershipsError;
      return new Set((memberships ?? []).map((item) => item.coalition_id));
    },
  });
  const products = data?.products ?? [];
  const coalitions = data?.coalitions ?? [];
  const categories = useMemo(() => ["All essentials", ...new Set(products.map((p) => p.category))], [products]);
  const visibleProducts = products.filter((product) =>
    (activeFilter === "All essentials" || product.category === activeFilter) &&
    `${product.name} ${product.category}`.toLowerCase().includes(searchTerm.toLowerCase()),
  );
  const visibleCoalitions = coalitions.filter((coalition) => !myGroupsView || myCoalitionIdsQuery.data?.has(coalition.id));

  const requireAuth = () => {
    if (user) return true;
    setAuthMode("signin");
    setAuthOpen(true);
    return false;
  };

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) toast.error(signOutError.message);
  };

  const joinMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error: rpcError } = await supabase.rpc("join_buyer_coalition", { p_coalition_id: id });
      if (rpcError) throw rpcError;
    },
    onSuccess: async (_result, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["coalition-detail", id] }),
        queryClient.invalidateQueries({ queryKey: ["my-coalitions"] }),
        queryClient.invalidateQueries({ queryKey: ["marketplace-overview"] }),
      ]);
      toast.success("You joined this buying group.");
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  const openCreate = (product?: Product) => {
    if (!requireAuth()) return;
    createForm.reset(product);
    setCreateOpen(true);
  };

  const openGroup = (coalition: PublicCoalition) => {
    setSelected(coalition);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-primary/15 bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-[1440px] items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium sm:text-sm">
          <Sparkles className="size-4 shrink-0" />
          <span>Good things cost less when we buy together.</span>
          <a href="#groups" className="hidden items-center gap-1 underline underline-offset-4 sm:inline-flex">Explore groups <ArrowRight className="size-3" /></a>
        </div>
      </div>

      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <a href="#top" className="flex shrink-0 items-center gap-3" aria-label="Together Market home">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><ShoppingBasket className="size-5" /></span>
            <span className="hidden sm:block"><span className="block font-display text-lg font-semibold leading-5">together<span className="text-primary">market</span></span><span className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Buy well. Buy together.</span></span>
          </a>
          <nav className="hidden items-center gap-8 text-sm font-medium md:flex" aria-label="Main navigation">
            <a href="#market" className="text-foreground transition-colors hover:text-primary">Marketplace</a>
            <a href="#groups" className="text-muted-foreground transition-colors hover:text-primary">Buying groups</a>
            <button className="text-muted-foreground transition-colors hover:text-primary" onClick={() => { if (requireAuth()) setMyGroupsView((v) => !v); }}>{myGroupsView ? "All groups" : "My groups"}</button>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            {user ? <>
              <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-2 sm:flex">
                <span className="grid size-7 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{(user.user_metadata?.["display_name"] ?? user.email ?? "M").slice(0, 1).toUpperCase()}</span>
                <span className="max-w-32 truncate text-sm font-medium">{user.user_metadata?.["display_name"] ?? user.email?.split("@")[0]}</span>
              </div>
              <Button aria-label="Sign out" variant="ghost" size="icon" onClick={signOut} title="Sign out"><LogOut /></Button>
            </> : <Button variant="outline" className="h-10 px-4" onClick={() => { setAuthMode("signin"); setAuthOpen(true); }}>Sign in</Button>}
            <Button className="hidden h-10 px-4 sm:inline-flex" onClick={() => openCreate()}><span className="text-base">+</span> Start a group</Button>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Toggle navigation" onClick={() => setMobileMenuOpen((v) => !v)}>{mobileMenuOpen ? <X /> : <Menu />}</Button>
          </div>
        </div>
        {mobileMenuOpen && <div className="grid gap-1 border-t border-border px-4 py-3 md:hidden">
          <a href="#market" onClick={() => setMobileMenuOpen(false)} className="px-2 py-2 text-sm">Marketplace</a>
          <a href="#groups" onClick={() => setMobileMenuOpen(false)} className="px-2 py-2 text-sm">Buying groups</a>
          <button className="px-2 py-2 text-left text-sm" onClick={() => { if (requireAuth()) setMyGroupsView((v) => !v); setMobileMenuOpen(false); }}>My groups</button>
          <Button className="mt-2 sm:hidden" onClick={() => { setMobileMenuOpen(false); openCreate(); }}>+ Start a group</Button>
        </div>}
      </header>

      <main id="top" className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <section className="relative grid min-h-[400px] items-center overflow-hidden border-b border-border py-12 md:min-h-[420px] md:grid-cols-[1.08fr_0.92fr] md:py-16" aria-labelledby="welcome-title">
          <div className="relative z-10 max-w-[610px] pb-5 md:pb-10">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card px-3 py-1.5 text-xs font-semibold text-primary"><span className="size-2 rounded-full bg-primary" /> Community buying, made simple</div>
            <h1 id="welcome-title" className="font-display text-4xl font-semibold leading-[1.08] sm:text-5xl">The market is better<br className="hidden sm:block" /> when we buy <span className="text-primary">together.</span></h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Join neighbours to unlock wholesale prices on the essentials your home already needs.</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href="#groups"><Button size="lg" className="gap-2">Find a buying group <ArrowRight /></Button></a>
              <Button size="lg" variant="outline" className="gap-2" onClick={() => openCreate()}><span className="text-base">+</span> Start a group</Button>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-primary" /> Community-led</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-primary" /> Local suppliers</span>
              <span className="inline-flex items-center gap-1.5"><Leaf className="size-4 text-primary" /> Everyday essentials</span>
            </div>
          </div>
          <div className="relative hidden min-h-[350px] md:block">
            <div className="absolute right-[5%] top-[4%] h-[89%] w-[87%] rotate-2 rounded-[48%_52%_48%_52%/42%_44%_56%_58%] bg-accent/70" />
            <img src={getProductImage("rice")} alt="A bag of premium long-grain rice" className="absolute right-[11%] top-[8%] h-[76%] w-[70%] rounded-[42%_42%_8px_8px] object-cover shadow-xl" />
            <div className="absolute bottom-[3%] left-[2%] flex items-center gap-3 border border-border bg-card p-4 shadow-lg">
              <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary"><Users className="size-5" /></span>
              <span><span className="block text-xs text-muted-foreground">Better prices start</span><span className="font-display text-lg font-semibold">with your community</span></span>
            </div>
            <span className="absolute right-[2%] top-[5%] grid size-14 place-items-center rounded-full bg-card text-primary shadow-md"><Sparkles className="size-6" /></span>
          </div>
        </section>

        <section className="grid grid-cols-2 border-b border-border sm:grid-cols-4" aria-label="Marketplace highlights">
          <StatTile value="Local" label="trusted sellers" icon={<MapPin />} />
          <StatTile value="Together" label="stronger buying power" icon={<Users />} />
          <StatTile value="Clear" label="group prices upfront" icon={<ShieldCheck />} />
          <StatTile value="Your call" label="members elect a leader" icon={<VoteIcon />} />
        </section>

        <section id="market" className="scroll-mt-24 py-12 sm:py-16">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">The essentials shelf</p><h2 className="mt-2 font-display text-3xl font-semibold">Find your next group buy</h2><p className="mt-2 text-sm text-muted-foreground">Everyday favourites, offered at local wholesale prices.</p></div>
            <label className="flex h-11 w-full items-center gap-2 border border-input bg-card px-3 sm:max-w-72"><span className="text-lg text-muted-foreground">⌕</span><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search essentials" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" aria-label="Search essentials" /></label>
          </div>
          <div className="mt-7 flex flex-wrap gap-2" role="tablist" aria-label="Filter products by category">
            {categories.map((category) => <Button key={category} role="tab" aria-selected={activeFilter === category} variant={activeFilter === category ? "default" : "outline"} size="sm" className="rounded-full px-4" onClick={() => setActiveFilter(category)}>{category}</Button>)}
          </div>
          {isLoading ? <div className="grid gap-5 py-8 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map((i) => <div key={i} className="h-[340px] animate-pulse bg-muted" />)}</div> : error ? <div className="py-12 text-center text-sm text-destructive">{friendlyError(error)}</div> : visibleProducts.length ? <div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{visibleProducts.map((product) => {
            const offer = data?.offers.find((item) => item.product_id === product.id);
            const seller = offer ? data?.sellers.find((item) => item.id === offer.seller_id) : null;
            const tiers = offer ? parsePriceTiers(offer.price_tiers) : [];
            const groupPrice = offer ? groupPriceAt(tiers, offer.minimum_quantity) : undefined;
            const saving = groupPrice ? Math.round((product.retail_price_ngn - groupPrice) / product.retail_price_ngn * 100) : 0;
            return <article key={product.id} className="group flex min-w-0 flex-col border border-border bg-card transition-shadow hover:shadow-lg">
              <div className="relative aspect-[1.25/1] overflow-hidden bg-muted"><img src={getProductImage(product.image_key)} alt={product.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />{saving > 0 && <Badge className="absolute left-3 top-3 border-0 bg-primary text-primary-foreground">Save {saving}%</Badge>}<span className="absolute bottom-3 right-3 bg-card/95 px-2.5 py-1 text-xs font-medium">MOQ {offer?.minimum_quantity ?? "—"}</span></div>
              <div className="flex flex-1 flex-col p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">{product.category}</p><h3 className="mt-1.5 font-display text-xl font-semibold leading-snug">{product.name}</h3><p className="mt-1 text-xs text-muted-foreground">{product.unit_label}</p>
                <div className="mt-4 flex items-end justify-between gap-2"><div><span className="block text-[11px] text-muted-foreground">from</span><span className="font-display text-2xl font-semibold text-primary">{groupPrice ? formatNaira(groupPrice) : "Ask for price"}</span></div><span className="pb-1 text-xs text-muted-foreground">was {formatNaira(product.retail_price_ngn)}</span></div>
                <div className="mt-auto pt-4"><div className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 text-primary" /><span className="truncate">{seller?.business_name ?? "Local supplier"}</span></div><Button className="w-full" variant="outline" onClick={() => openCreate(product)}>Start a group <ArrowRight /></Button></div>
              </div>
            </article>;
          })}</div> : <div className="border border-dashed border-border py-16 text-center text-sm text-muted-foreground">No essentials match that search.</div>}
        </section>

        <section id="groups" className="scroll-mt-24 border-t border-border py-12 sm:py-16">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Neighbours are getting together</p><h2 className="mt-2 font-display text-3xl font-semibold">{myGroupsView ? "Your buying groups" : "Open buying groups"}</h2><p className="mt-2 max-w-xl text-sm text-muted-foreground">Join a community buying group or start one for your street, shop, or circle.</p></div><Button variant="outline" className="self-start sm:self-auto" onClick={() => setMyGroupsView((v) => !v)}>{myGroupsView ? "Browse all groups" : "View my groups"}<ArrowRight /></Button></div>
          {isLoading ? <div className="mt-7 grid gap-4 lg:grid-cols-3">{[0,1,2].map((i) => <div key={i} className="h-64 animate-pulse bg-muted" />)}</div> : error ? null : visibleCoalitions.length ? <div className="mt-7 grid gap-4 lg:grid-cols-3">{visibleCoalitions.map((coalition) => <GroupCard key={coalition.id} coalition={coalition} onOpen={() => openGroup(coalition)} />)}</div> : <div className="border border-dashed border-border py-16 text-center"><Users className="mx-auto size-8 text-muted-foreground"/><h3 className="mt-3 font-display text-xl font-semibold">{myGroupsView ? "No groups yet" : "No open groups just now"}</h3><p className="mt-1 text-sm text-muted-foreground">Bring your community together and start the next one.</p><Button className="mt-5" onClick={() => openCreate()}>Start a buying group</Button></div>}
        </section>

        <section className="mb-12 grid gap-6 border-y border-border bg-secondary/55 px-5 py-8 sm:mb-16 sm:grid-cols-[1fr_auto] sm:items-center sm:px-8 sm:py-10">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">A fairer way to stock up</p><h2 className="mt-2 max-w-xl font-display text-2xl font-semibold">Your community chooses its leader. Everyone sees the group price.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Members vote together, make a pledge, and coordinate the order. Payments are arranged directly with the group leader for now.</p></div>
          <a href="#groups"><Button variant="outline" className="gap-2">Browse groups <ArrowRight /></Button></a>
        </section>
      </main>
      <footer className="border-t border-border"><div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8"><span className="font-display text-sm font-semibold text-foreground">together<span className="text-primary">market</span></span><span>Buying together for better everyday prices.</span><span>Prices shown in Nigerian naira.</span></div></footer>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} mode={authMode} onModeChange={setAuthMode} />
      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} initialProduct={createForm.product} products={products} offers={data?.offers ?? []} sellers={data?.sellers ?? []} onCreated={async (id) => { setCreateOpen(false); await queryClient.invalidateQueries({ queryKey: ["marketplace-overview"] }); await queryClient.invalidateQueries({ queryKey: ["my-coalitions"] }); toast.success("Your buying group is ready. Invite your community to join."); const created = await queryClient.fetchQuery({ queryKey: ["marketplace-overview"], queryFn: getMarketplaceOverview }); const match = created.coalitions.find((item) => item.id === id); if (match) openGroup(match); }} />
      <GroupDetailDialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }} coalition={detailQuery.data} loading={detailQuery.isLoading} currentUserId={user?.id} requireAuth={requireAuth} onJoined={() => { if (selected) joinMutation.mutate(selected.id); }} joining={joinMutation.isPending} onRefresh={() => { if (selected) void queryClient.invalidateQueries({ queryKey: ["coalition-detail", selected.id] }); }} />
    </div>
  );
}

const createForm = {
  product: null as Product | null,
  reset(product?: Product) { this.product = product ?? null; },
};

function StatTile({ value, label, icon }: { value: string; label: string; icon: React.ReactNode }) {
  return <div className="flex items-center gap-3 border-r border-border px-3 py-5 last:border-r-0 sm:px-5"><span className="hidden text-primary sm:block">{icon}</span><span><span className="block font-display text-base font-semibold sm:text-lg">{value}</span><span className="block text-[11px] text-muted-foreground sm:text-xs">{label}</span></span></div>;
}

function GroupCard({ coalition, onOpen }: { coalition: PublicCoalition; onOpen: () => void }) {
  const progress = Math.min(100, Math.round(coalition.member_count / coalition.target_quantity * 100));
  const deadlineDays = Math.max(0, Math.ceil((new Date(coalition.contribution_deadline).getTime() - Date.now()) / 86_400_000));
  return <article className="flex flex-col border border-border bg-card p-5 transition-shadow hover:shadow-lg sm:p-6">
    <div className="flex items-start justify-between gap-3"><span className="inline-flex items-center gap-1.5 bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground"><MapPin className="size-3"/>{coalition.community_name}</span><span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3.5"/>{deadlineDays ? `${deadlineDays} days left` : "Closes today"}</span></div>
    <div className="mt-5 flex items-center gap-4"><img src={getProductImage(coalition.product?.image_key ?? "")} alt={coalition.product?.name ?? ""} className="size-[76px] shrink-0 object-cover"/><div className="min-w-0"><h3 className="font-display text-xl font-semibold leading-snug">{coalition.title}</h3><p className="mt-1 text-xs text-muted-foreground">{coalition.product?.name} · {coalition.product?.unit_label}</p></div></div>
    <div className="mt-5 flex items-end justify-between"><span className="text-xs text-muted-foreground">Group price</span><span className="font-display text-2xl font-semibold text-primary">{coalition.unitGroupPrice ? formatNaira(coalition.unitGroupPrice) : "—"}</span></div>
    <div className="mt-4"><div className="mb-2 flex justify-between text-xs"><span className="font-medium">Group progress</span><span className="text-muted-foreground">{coalition.member_count} of {coalition.target_quantity} units</span></div><Progress value={progress} className="h-2"/><div className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>{progress}% of goal</span><span>MOQ {coalition.offer?.minimum_quantity ?? coalition.target_quantity}</span></div></div>
    <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4"><span className="max-w-[60%] truncate text-xs text-muted-foreground">{coalition.seller?.business_name ?? "Local supplier"}</span><Button size="sm" onClick={onOpen}>View group <ArrowRight /></Button></div>
  </article>;
}

function AuthDialog({ open, onOpenChange, mode, onModeChange }: { open: boolean; onOpenChange: (open: boolean) => void; mode: "signin" | "signup"; onModeChange: (mode: "signin" | "signup") => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (user && open) onOpenChange(false);
  }, [user, open, onOpenChange]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice("Check your email for a confirmation link before signing in.");
          return;
        }
        toast.success("Welcome to Together Market.");
        onOpenChange(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onOpenChange(false);
        toast.success("You’re signed in.");
      }
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  async function socialSignIn(provider: "google" | "lovable") {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) throw result.error;
      if (result.redirected) return;
      onOpenChange(false);
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
    <DialogHeader><p className="mx-auto mb-2 grid size-11 place-items-center rounded-full bg-primary/10 text-primary"><ShoppingBasket className="size-5"/></p><DialogTitle className="text-center font-display text-2xl">{mode === "signin" ? "Welcome back" : "Join the community"}</DialogTitle><DialogDescription className="text-center">{mode === "signin" ? "Sign in to join a buying group or start your own." : "Create an account to buy together with your community."}</DialogDescription></DialogHeader>
    <div className="mt-2 grid gap-2 sm:grid-cols-2"><Button variant="outline" disabled={busy} onClick={() => void socialSignIn("google")}>Continue with Google</Button><Button variant="outline" disabled={busy} onClick={() => void socialSignIn("lovable")}>Continue with Lovable</Button></div>
    <div className="my-1 flex items-center gap-3 text-[11px] text-muted-foreground"><span className="h-px flex-1 bg-border"/>or use email<span className="h-px flex-1 bg-border"/></div>
    <form onSubmit={(event) => void submit(event)} className="grid gap-4">
      {mode === "signup" && <div className="grid gap-2"><Label htmlFor="member-name">Display name</Label><Input id="member-name" required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="How your group knows you" autoComplete="name"/></div>}
      <div className="grid gap-2"><Label htmlFor="member-email">Email address</Label><Input id="member-email" required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></div>
      <div className="grid gap-2"><Label htmlFor="member-password">Password</Label><Input id="member-password" required minLength={6} type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters"/></div>
      {notice && <p role="status" className="border border-primary/20 bg-primary/5 p-3 text-sm text-primary">{notice}</p>}
      <Button className="w-full" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</Button>
    </form>
    <p className="text-center text-sm text-muted-foreground">{mode === "signin" ? "New to Together Market?" : "Already have an account?"} <button className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => { onModeChange(mode === "signin" ? "signup" : "signin"); setNotice(""); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
  </DialogContent></Dialog>;
}

function CreateGroupDialog({ open, onOpenChange, initialProduct, products, offers, sellers, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; initialProduct: Product | null; products: Product[]; offers: Offer[]; sellers: Seller[]; onCreated: (id: string) => Promise<void> }) {
  const [productId, setProductId] = useState("");
  const [title, setTitle] = useState("");
  const [community, setCommunity] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const pickedOffer = offers.find((offer) => offer.product_id === productId);
  const pickedProduct = products.find((product) => product.id === productId);
  const tiers = pickedOffer ? parsePriceTiers(pickedOffer.price_tiers) : [];
  const minimum = pickedOffer?.minimum_quantity ?? 2;
  const quantity = Math.max(0, Number(target) || 0);
  const price = groupPriceAt(tiers, quantity);

  useEffect(() => {
    if (!open) return;
    const firstProductId = initialProduct?.id ?? products[0]?.id ?? "";
    setProductId(firstProductId);
    setTarget(String(offers.find((item) => item.product_id === firstProductId)?.minimum_quantity ?? 5));
    setTitle("");
    setCommunity("");
  }, [open, initialProduct, products, offers]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pickedOffer || !productId) return;
    setBusy(true);
    try {
      const { data: id, error } = await supabase.rpc("create_buyer_coalition", {
        p_title: title.trim(), p_community_name: community.trim(), p_product_id: productId,
        p_supplier_offer_id: pickedOffer.id, p_target_quantity: Number(target),
      });
      if (error) throw error;
      await onCreated(id);
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
    <DialogHeader><DialogTitle className="font-display text-2xl">Start a buying group</DialogTitle><DialogDescription>Set a shared goal and invite your community to join.</DialogDescription></DialogHeader>
    <form onSubmit={(event) => void submit(event)} className="mt-2 grid gap-4">
      <div className="grid gap-2"><Label htmlFor="new-group-title">Group name</Label><Input id="new-group-title" required minLength={3} maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Rice for the block"/></div>
      <div className="grid gap-2"><Label htmlFor="new-group-community">Community or area</Label><Input id="new-group-community" required minLength={2} maxLength={80} value={community} onChange={(event) => setCommunity(event.target.value)} placeholder="e.g. Yaba neighbours"/></div>
      <div className="grid gap-2"><Label htmlFor="new-group-product">Choose an essential</Label><select id="new-group-product" value={productId} onChange={(event) => { setProductId(event.target.value); const nextOffer = offers.find((item) => item.product_id === event.target.value); setTarget(String(nextOffer?.minimum_quantity ?? 2)); }} className="h-10 w-full border border-input bg-card px-3 text-sm">{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.unit_label}</option>)}</select></div>
      <div className="grid gap-2"><Label htmlFor="new-group-target">Group goal</Label><div className="flex items-center gap-2"><Input id="new-group-target" required type="number" min={minimum} max={1000} value={target} onChange={(event) => setTarget(event.target.value)} /><span className="shrink-0 text-sm text-muted-foreground">units · minimum {minimum}</span></div><p className="text-xs text-muted-foreground">{price && pickedProduct ? `${formatNaira(price)} per ${pickedProduct.unit_label} at this goal` : "Meet the supplier minimum to unlock the group price."}</p></div>
      <div className="flex items-center gap-2 border border-border bg-secondary/40 p-3 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary"/>Members elect a leader after joining. No payment is collected here.</div>
      <Button type="submit" disabled={busy || !pickedOffer || quantity < minimum}>{busy ? "Creating group…" : "Create buying group"}</Button>
    </form>
  </DialogContent></Dialog>;
}

function GroupDetailDialog({ open, onOpenChange, coalition, loading, currentUserId, requireAuth, onJoined, joining, onRefresh }: { open: boolean; onOpenChange: (open: boolean) => void; coalition: CoalitionDetail | undefined; loading: boolean; currentUserId: string | undefined; requireAuth: () => boolean; onJoined: () => void; joining: boolean; onRefresh: () => void }) {
  const [pledgeQuantity, setPledgeQuantity] = useState("1");
  const [busyAction, setBusyAction] = useState(false);
  useEffect(() => { setPledgeQuantity("1"); }, [coalition?.id]);
  const isMember = coalition?.members.some((member) => member.user_id === currentUserId) ?? false;
  const isLeader = coalition?.leader_id === currentUserId && Boolean(currentUserId);
  const tally = useMemo(() => {
    const result = new Map<string, number>();
    coalition?.votes.forEach((vote) => result.set(vote.candidate_id, (result.get(vote.candidate_id) ?? 0) + 1));
    return result;
  }, [coalition?.votes]);
  const currentPledge = coalition?.myContribution;
  const quantityNumber = Math.max(1, Number(pledgeQuantity) || 1);
  const pledgeUnitPrice = coalition?.unitGroupPrice;
  const pledgeAmount = pledgeUnitPrice ? pledgeUnitPrice * quantityNumber : null;
  const receivedUnits = coalition?.contributions.filter((item) => item.status === "received").reduce((sum, item) => sum + item.quantity_units, 0) ?? 0;

  async function runAction(action: () => Promise<void>, success: string) {
    setBusyAction(true);
    try { await action(); onRefresh(); toast.success(success); }
    catch (error) { toast.error(friendlyError(error)); }
    finally { setBusyAction(false); }
  }

  async function vote(candidateId: string) {
    if (!requireAuth()) return;
    if (!isMember) { toast.message("Join the group before voting."); return; }
    setBusyAction(true);
    try {
      const { data, error } = await supabase.rpc("cast_coalition_leader_vote", { p_coalition_id: coalition?.id ?? "", p_candidate_id: candidateId });
      if (error) throw error;
      onRefresh();
      if (typeof data === "string" && data) {
        const elected = coalition?.members.find((member) => member.user_id === data)?.profile?.display_name ?? "A member";
        toast.success(`Majority reached — ${elected} is now the group leader.`);
      } else {
        toast.success("Your vote has been recorded. A simple majority decides the leader.");
      }
    } catch (error) { toast.error(friendlyError(error)); }
    finally { setBusyAction(false); }
  }

  async function pledge() {
    if (!requireAuth()) return;
    await runAction(async () => {
      const { error } = await supabase.rpc("pledge_group_contribution", { p_coalition_id: coalition?.id ?? "", p_quantity: quantityNumber });
      if (error) throw error;
    }, "Your pledge has been saved. No payment was taken.");
  }

  async function confirmContribution(id: string) {
    await runAction(async () => {
      const { error } = await supabase.rpc("confirm_group_contribution_received", { p_contribution_id: id });
      if (error) throw error;
    }, "Contribution confirmed.");
  }

  async function submitOrder() {
    await runAction(async () => {
      const { error } = await supabase.rpc("submit_collective_order", { p_coalition_id: coalition?.id ?? "" });
      if (error) throw error;
    }, "Order coordination started. Settlement happens outside this app.");
  }

  if (loading || !coalition) return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><div className="py-16 text-center text-sm text-muted-foreground">Loading this buying group…</div></DialogContent></Dialog>;

  const progress = Math.min(100, Math.round(coalition.member_count / coalition.target_quantity * 100));
  const canContribute = coalition.status === "fundraising" && isMember;
  const candidates = coalition.members;

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
    <div className="relative border-b border-border p-5 sm:p-7"><div className="flex items-start gap-4"><img src={getProductImage(coalition.product?.image_key ?? "")} alt={coalition.product?.name ?? ""} className="size-20 shrink-0 object-cover sm:size-24"/><div className="min-w-0 flex-1"><span className="inline-flex items-center gap-1 text-xs font-medium text-primary"><MapPin className="size-3.5"/>{coalition.community_name}</span><DialogTitle className="mt-1 font-display text-2xl">{coalition.title}</DialogTitle><DialogDescription className="mt-1">{coalition.product?.name} · {coalition.product?.unit_label}</DialogDescription>{coalition.leader_id && <span className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><Crown className="size-3.5"/>{coalition.members.find((member) => member.user_id === coalition.leader_id)?.profile?.display_name ?? "Leader"} leads this group</span>}</div></div><div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-3"><div><span className="block text-xs text-muted-foreground">Group price</span><span className="font-display text-xl font-semibold text-primary">{coalition.unitGroupPrice ? formatNaira(coalition.unitGroupPrice) : "—"}</span></div><div><span className="block text-xs text-muted-foreground">Supplier minimum</span><span className="font-semibold">{coalition.offer?.minimum_quantity ?? coalition.target_quantity} units</span></div><div className="col-span-2 sm:col-span-1"><span className="block text-xs text-muted-foreground">Supplier</span><span className="truncate text-sm font-medium">{coalition.seller?.business_name ?? "Local supplier"}</span></div></div></div>
    <div className="space-y-6 p-5 sm:p-7">
      <div><div className="mb-2 flex justify-between text-sm"><span className="font-semibold">Group progress</span><span className="text-muted-foreground">{coalition.member_count} / {coalition.target_quantity} units</span></div><Progress value={progress} className="h-2.5"/><p className="mt-2 text-xs text-muted-foreground">{progress}% of the group goal · deadline {new Date(coalition.contribution_deadline).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</p></div>
      {coalition.status === "completed" ? <div className="border border-border bg-secondary p-4 font-semibold">This buying group is complete.</div> : <PaymentCheckoutPanel coalition={coalition} orderReady={coalition.status === "order_submitted"} />}
      {coalition.status === "open" && <section className="border-t border-border pt-5"><div className="flex items-center justify-between gap-3"><div><h3 className="font-display text-xl font-semibold">Choose a group leader</h3><p className="mt-1 text-xs text-muted-foreground">{coalition.member_count < 2 ? "At least 2 members must join before voting opens." : "Members vote for a trusted community member — a simple majority elects the leader."}</p></div><span className="text-xs text-muted-foreground">{coalition.votes.length} vote{coalition.votes.length === 1 ? "" : "s"}</span></div>
        {!currentUserId && <p className="mt-4 border border-border bg-secondary/50 p-3 text-sm text-muted-foreground">Sign in and join to take part in the election.</p>}
        {currentUserId && !isMember && <Button className="mt-4 w-full sm:w-auto" disabled={joining} onClick={onJoined}>{joining ? "Joining…" : "Join this group to vote"}<ArrowRight/></Button>}
        {isMember && candidates.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{candidates.map((member) => { const mine = coalition.myVote === member.user_id; const count = tally.get(member.user_id) ?? 0; return <div key={member.user_id} className="flex items-center justify-between gap-3 border border-border p-3"><span className="min-w-0"><span className="block truncate text-sm font-medium">{member.profile?.display_name ?? "Community member"}{member.user_id === currentUserId ? " (you)" : ""}</span><span className="text-xs text-muted-foreground">{count} vote{count === 1 ? "" : "s"}</span></span><Button size="sm" variant={mine ? "secondary" : "outline"} disabled={busyAction || coalition.member_count < 2} onClick={() => void vote(member.user_id)}>{mine ? <><Check/>Voted</> : "Vote"}</Button></div>; })}</div> : isMember ? <p className="mt-3 text-sm text-muted-foreground">Members can vote once more neighbours join.</p> : null}
        {isMember && coalition.member_count < 2 && <p className="mt-3 text-xs text-muted-foreground">Voting is locked until a second member joins — a simple majority then elects the leader.</p>}
      </section>}
      {coalition.status === "fundraising" && <section className="border-t border-border pt-5"><div className="flex items-center justify-between"><div><h3 className="font-display text-xl font-semibold">Contributions</h3><p className="mt-1 text-xs text-muted-foreground">Pledge a quantity for coordination with your leader.</p></div><Badge variant="secondary">Fundraising</Badge></div>
        {canContribute ? <div className="mt-4 border border-border bg-secondary/30 p-4"><div className="grid gap-3 sm:grid-cols-[1fr_auto]"><div className="grid gap-1.5"><Label htmlFor="pledge-quantity">Your quantity</Label><Input id="pledge-quantity" type="number" min={1} max={coalition.target_quantity} value={pledgeQuantity} onChange={(event) => setPledgeQuantity(event.target.value)}/></div><div className="flex flex-col justify-end text-right"><span className="text-xs text-muted-foreground">Estimated pledge</span><span className="font-display text-xl font-semibold text-primary">{pledgeAmount ? formatNaira(pledgeAmount) : "—"}</span></div></div><Button className="mt-3 w-full" disabled={busyAction || quantityNumber > coalition.target_quantity} onClick={() => void pledge()}>{currentPledge ? "Update my pledge" : "Save my pledge"}</Button><p className="mt-2 text-[11px] text-muted-foreground">This saves a pledge only; no money is collected.</p></div> : !isMember ? <Button className="mt-4" onClick={onJoined} disabled={joining}>{joining ? "Joining…" : "Join to contribute"}</Button> : null}
        <div className="mt-4 space-y-2">{coalition.contributions.length ? coalition.contributions.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2.5"><span><span className="block text-sm font-medium">{item.profile?.display_name ?? "Community member"}</span><span className="text-xs text-muted-foreground">{item.quantity_units} units · {formatNaira(item.amount_ngn)}</span></span><div className="flex items-center gap-2">{item.status === "received" ? <Badge variant="secondary">Received</Badge> : <Badge variant="outline">Pledged</Badge>}{isLeader && item.status === "pledged" && <Button size="sm" variant="outline" disabled={busyAction} onClick={() => void confirmContribution(item.id)}>Confirm received</Button>}</div></div>) : <p className="text-sm text-muted-foreground">No pledges yet.</p>}</div>
        {isLeader && <div className="mt-4 border-t border-border pt-4"><div className="flex items-center justify-between text-sm"><span>Received units</span><span className="font-semibold">{receivedUnits} / {coalition.target_quantity}</span></div><Button className="mt-3 w-full" variant="outline" disabled={busyAction || receivedUnits < coalition.target_quantity} onClick={() => void submitOrder()}>Prepare collective order <ArrowRight/></Button><p className="mt-2 text-[11px] text-muted-foreground">Available when received quantities meet the goal. Payment settlement goes live soon.</p></div>}
      </section>}
      <div className="flex items-start gap-2 border-t border-border pt-4 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary"/><p>Group decisions and pledges are visible to members. Payment settlement is not enabled in the app.</p></div>
    </div>
  </DialogContent></Dialog>;
}

function PaymentCheckoutPanel({ coalition, orderReady }: { coalition: CoalitionDetail; orderReady: boolean }) {
  const [method, setMethod] = useState("card");
  const unitPrice = coalition.order?.unit_price_ngn ?? coalition.unitGroupPrice ?? 0;
  const quantity = coalition.order?.quantity_units ?? coalition.target_quantity;
  const total = coalition.order?.total_amount_ngn ?? unitPrice * quantity;
  const methods = [
    { id: "card", label: "Debit card", hint: "Visa, Mastercard, Verve", icon: <CreditCard className="size-4" /> },
    { id: "transfer", label: "Bank transfer", hint: "Pay directly from your bank app", icon: <Landmark className="size-4" /> },
    { id: "ussd", label: "USSD", hint: "Dial a short code to approve", icon: <Smartphone className="size-4" /> },
  ];
  return <section className="border border-primary/20 bg-primary/5 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-3">
      <p className="flex items-center gap-2 font-semibold text-primary"><PackageCheck className="size-5" />{orderReady ? "Group order ready" : "Payment & checkout"}</p>
      <Badge className="border-0 bg-accent text-accent-foreground">Payments coming soon</Badge>
    </div>
    <p className="mt-1 text-sm text-muted-foreground">{orderReady ? "The group reached its goal. Checkout below is a preview — it goes live once payment is switched on." : "This is the checkout view every group uses once its goal is met. It is a preview — no card details are collected and no money moves yet."}</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <div className="border border-border bg-card p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">Order summary</p>
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-2"><span className="text-muted-foreground">{coalition.product?.name ?? "Group item"}</span><span>{quantity} × {formatNaira(unitPrice)}</span></div>
          <div className="flex justify-between gap-2"><span className="text-muted-foreground">Supplier</span><span className="max-w-[55%] truncate text-right">{coalition.seller?.business_name ?? "Local supplier"}</span></div>
          <div className="flex justify-between gap-2"><span className="text-muted-foreground">Delivery</span><span>~{coalition.offer?.estimated_delivery_days ?? 3} days</span></div>
          <div className="flex justify-between gap-2 border-t border-border pt-2 font-semibold"><span>Total</span><span className="text-primary">{formatNaira(total)}</span></div>
        </div>
      </div>
      <div className="border border-border bg-card p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">Pay with</p>
        <div className="mt-3 space-y-2">
          {methods.map((option) => (
            <label key={option.id} className={`flex cursor-pointer items-center gap-3 border p-3 text-sm transition-colors ${method === option.id ? "border-primary bg-primary/5" : "border-border"}`}>
              <input type="radio" name="payment-method" className="accent-[var(--primary)]" checked={method === option.id} onChange={() => setMethod(option.id)} />
              <span className="text-primary">{option.icon}</span>
              <span><span className="block font-medium leading-tight">{option.label}</span><span className="text-xs text-muted-foreground">{option.hint}</span></span>
            </label>
          ))}
        </div>
        <Button className="mt-4 w-full" disabled aria-disabled="true">Pay {formatNaira(total)} now</Button>
        <p className="mt-2 text-[11px] text-muted-foreground">Checkout is not live yet — no card details are collected. Until payments switch on, the group leader coordinates payment directly.</p>
      </div>
    </div>
  </section>;
}

function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid login credentials/i.test(message)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email before signing in.";
  if (/user already registered/i.test(message)) return "An account with this email already exists. Try signing in.";
  if (/network|fetch/i.test(message)) return "Could not connect right now. Check your connection and try again.";
  return message.replace(/^Error:\s*/, "");
}