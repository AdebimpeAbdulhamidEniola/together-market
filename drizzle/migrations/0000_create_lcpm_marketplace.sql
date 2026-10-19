CREATE TABLE public.profiles (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, display_name text NOT NULL DEFAULT 'Community member' CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 60), avatar_url text, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in members can view profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Members create own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Members update own profile" ON public.profiles FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_member_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN INSERT INTO public.profiles(user_id,display_name,avatar_url) VALUES (NEW.id, COALESCE(NULLIF(btrim(NEW.raw_user_meta_data->>'display_name'),''),NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'),''),NULLIF(btrim(NEW.raw_user_meta_data->>'name'),''),'Community member'), NEW.raw_user_meta_data->>'avatar_url') ON CONFLICT(user_id) DO NOTHING; RETURN NEW; END; $$;
CREATE TRIGGER on_auth_user_created_make_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_member_profile();

CREATE TABLE public.sellers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_name text NOT NULL, location text NOT NULL, rating numeric(2,1) NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5), review_count integer NOT NULL DEFAULT 0 CHECK (review_count >= 0), is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.sellers TO anon, authenticated;
GRANT ALL ON public.sellers TO service_role;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active sellers are public" ON public.sellers FOR SELECT TO anon,authenticated USING (is_active);

CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, category text NOT NULL, unit_label text NOT NULL, image_key text NOT NULL, description text NOT NULL DEFAULT '', retail_price_ngn bigint NOT NULL CHECK (retail_price_ngn > 0), is_featured boolean NOT NULL DEFAULT false, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.products TO anon, authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active products are public" ON public.products FOR SELECT TO anon,authenticated USING (is_active);

CREATE TABLE public.supplier_offers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE, seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE, minimum_quantity integer NOT NULL CHECK (minimum_quantity > 0), price_tiers jsonb NOT NULL CHECK (jsonb_typeof(price_tiers) = 'array' AND jsonb_array_length(price_tiers) > 0), estimated_delivery_days integer NOT NULL DEFAULT 3 CHECK (estimated_delivery_days > 0), is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(product_id,seller_id));
GRANT SELECT ON public.supplier_offers TO anon,authenticated;
GRANT ALL ON public.supplier_offers TO service_role;
ALTER TABLE public.supplier_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active offers are public" ON public.supplier_offers FOR SELECT TO anon,authenticated USING (is_active);

CREATE TABLE public.coalitions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 80), community_name text NOT NULL CHECK (char_length(btrim(community_name)) BETWEEN 2 AND 80), product_id uuid NOT NULL REFERENCES public.products(id), supplier_offer_id uuid NOT NULL REFERENCES public.supplier_offers(id), owner_id uuid REFERENCES public.profiles(user_id), leader_id uuid REFERENCES public.profiles(user_id), target_quantity integer NOT NULL CHECK (target_quantity >= 2), member_count integer NOT NULL DEFAULT 0 CHECK (member_count >= 0), status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','fundraising','order_submitted','completed')), contribution_deadline timestamptz NOT NULL DEFAULT (now() + interval '7 days'), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.coalitions TO authenticated;
GRANT SELECT (id,title,community_name,product_id,supplier_offer_id,target_quantity,member_count,status,contribution_deadline,created_at) ON public.coalitions TO anon;
GRANT ALL ON public.coalitions TO service_role;
ALTER TABLE public.coalitions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.coalition_members (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), coalition_id uuid NOT NULL REFERENCES public.coalitions(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, joined_at timestamptz NOT NULL DEFAULT now(), UNIQUE(coalition_id,user_id));
GRANT SELECT ON public.coalition_members TO authenticated;
GRANT ALL ON public.coalition_members TO service_role;
ALTER TABLE public.coalition_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_coalition_member(p_coalition_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.coalition_members cm WHERE cm.coalition_id=p_coalition_id AND cm.user_id=auth.uid()); $$;
REVOKE ALL ON FUNCTION public.is_coalition_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_coalition_member(uuid) TO authenticated;

CREATE TABLE public.leader_votes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), coalition_id uuid NOT NULL REFERENCES public.coalitions(id) ON DELETE CASCADE, voter_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, candidate_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(coalition_id,voter_id));
GRANT SELECT ON public.leader_votes TO authenticated;
GRANT ALL ON public.leader_votes TO service_role;
ALTER TABLE public.leader_votes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.contributions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), coalition_id uuid NOT NULL REFERENCES public.coalitions(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, quantity_units integer NOT NULL CHECK (quantity_units > 0), amount_ngn bigint NOT NULL CHECK (amount_ngn > 0), status text NOT NULL DEFAULT 'pledged' CHECK (status IN ('pledged','received')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(coalition_id,user_id));
GRANT SELECT ON public.contributions TO authenticated;
GRANT ALL ON public.contributions TO service_role;
ALTER TABLE public.contributions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.collective_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), coalition_id uuid NOT NULL UNIQUE REFERENCES public.coalitions(id) ON DELETE CASCADE, supplier_offer_id uuid NOT NULL REFERENCES public.supplier_offers(id), quantity_units integer NOT NULL CHECK (quantity_units > 0), unit_price_ngn bigint NOT NULL CHECK (unit_price_ngn > 0), total_amount_ngn bigint NOT NULL CHECK (total_amount_ngn > 0), status text NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN ('awaiting_payment','placed','delivered','cancelled')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.collective_orders TO authenticated;
GRANT ALL ON public.collective_orders TO service_role;
ALTER TABLE public.collective_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Browse open coalitions" ON public.coalitions FOR SELECT TO anon USING (status='open');
CREATE POLICY "Authenticated users browse open or joined coalitions" ON public.coalitions FOR SELECT TO authenticated USING (status='open' OR public.is_coalition_member(id));
CREATE POLICY "Members read membership list" ON public.coalition_members FOR SELECT TO authenticated USING (public.is_coalition_member(coalition_id));
CREATE POLICY "Members read election results" ON public.leader_votes FOR SELECT TO authenticated USING (public.is_coalition_member(coalition_id));
CREATE POLICY "Members read contributions" ON public.contributions FOR SELECT TO authenticated USING (public.is_coalition_member(coalition_id));
CREATE POLICY "Members read collective orders" ON public.collective_orders FOR SELECT TO authenticated USING (public.is_coalition_member(coalition_id));

CREATE OR REPLACE FUNCTION public.sync_coalition_member_count() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE cid uuid; BEGIN cid:=CASE WHEN TG_OP='DELETE' THEN OLD.coalition_id ELSE NEW.coalition_id END; UPDATE public.coalitions SET member_count=(SELECT count(*)::integer FROM public.coalition_members WHERE coalition_id=cid) WHERE id=cid; IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END; $$;
CREATE TRIGGER update_coalition_member_count AFTER INSERT OR DELETE ON public.coalition_members FOR EACH ROW EXECUTE FUNCTION public.sync_coalition_member_count();

CREATE OR REPLACE FUNCTION public.create_buyer_coalition(p_title text,p_community_name text,p_product_id uuid,p_supplier_offer_id uuid,p_target_quantity integer) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE cid uuid; min_qty integer; offer_product uuid; uid uuid:=auth.uid(); BEGIN IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to start a buying group'; END IF; IF char_length(btrim(p_title)) NOT BETWEEN 3 AND 80 OR char_length(btrim(p_community_name)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Add a valid group and community name'; END IF; IF p_target_quantity<2 THEN RAISE EXCEPTION 'A group needs a goal of at least two items'; END IF; SELECT minimum_quantity,product_id INTO min_qty,offer_product FROM public.supplier_offers WHERE id=p_supplier_offer_id AND is_active; IF min_qty IS NULL OR offer_product<>p_product_id THEN RAISE EXCEPTION 'Choose an active supplier offer for this product'; END IF; IF p_target_quantity<min_qty THEN RAISE EXCEPTION 'Increase the group goal to meet this supplier minimum'; END IF; INSERT INTO public.coalitions(title,community_name,product_id,supplier_offer_id,owner_id,target_quantity) VALUES(btrim(p_title),btrim(p_community_name),p_product_id,p_supplier_offer_id,uid,p_target_quantity) RETURNING id INTO cid; INSERT INTO public.coalition_members(coalition_id,user_id) VALUES(cid,uid); RETURN cid; END; $$;
REVOKE ALL ON FUNCTION public.create_buyer_coalition(text,text,uuid,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_buyer_coalition(text,text,uuid,uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_buyer_coalition(p_coalition_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to join a buying group'; END IF; IF NOT EXISTS(SELECT 1 FROM public.coalitions WHERE id=p_coalition_id AND status='open' AND contribution_deadline>now()) THEN RAISE EXCEPTION 'This group is no longer open'; END IF; INSERT INTO public.coalition_members(coalition_id,user_id) VALUES(p_coalition_id,auth.uid()) ON CONFLICT(coalition_id,user_id) DO NOTHING; RETURN true; END; $$;
REVOKE ALL ON FUNCTION public.join_buyer_coalition(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_buyer_coalition(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.cast_coalition_leader_vote(p_coalition_id uuid,p_candidate_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE eligible integer; count_votes integer; winner uuid; BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to vote'; END IF; PERFORM 1 FROM public.coalitions WHERE id=p_coalition_id AND status='open' FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Leader voting is closed'; END IF; IF NOT public.is_coalition_member(p_coalition_id) THEN RAISE EXCEPTION 'Join this group before voting'; END IF; IF NOT EXISTS(SELECT 1 FROM public.coalition_members WHERE coalition_id=p_coalition_id AND user_id=p_candidate_id) THEN RAISE EXCEPTION 'Choose a current group member'; END IF; INSERT INTO public.leader_votes(coalition_id,voter_id,candidate_id) VALUES(p_coalition_id,auth.uid(),p_candidate_id) ON CONFLICT(coalition_id,voter_id) DO UPDATE SET candidate_id=EXCLUDED.candidate_id; SELECT count(*)::integer INTO eligible FROM public.coalition_members WHERE coalition_id=p_coalition_id; IF eligible<2 THEN RETURN NULL; END IF; SELECT candidate_id,count(*)::integer INTO winner,count_votes FROM public.leader_votes WHERE coalition_id=p_coalition_id GROUP BY candidate_id ORDER BY count(*) DESC,candidate_id LIMIT 1; IF count_votes*2>eligible THEN UPDATE public.coalitions SET leader_id=winner,status='fundraising' WHERE id=p_coalition_id; RETURN winner; END IF; RETURN NULL; END; $$;
REVOKE ALL ON FUNCTION public.cast_coalition_leader_vote(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cast_coalition_leader_vote(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.pledge_group_contribution(p_coalition_id uuid,p_quantity integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE offer uuid; goal integer; group_status text; price numeric; amount bigint; BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to pledge'; END IF; IF p_quantity<1 THEN RAISE EXCEPTION 'Choose at least one item'; END IF; SELECT supplier_offer_id,target_quantity,status INTO offer,goal,group_status FROM public.coalitions WHERE id=p_coalition_id; IF group_status<>'fundraising' THEN RAISE EXCEPTION 'This group is not collecting contributions'; END IF; IF NOT public.is_coalition_member(p_coalition_id) THEN RAISE EXCEPTION 'Join the group before pledging'; END IF; IF p_quantity>goal THEN RAISE EXCEPTION 'Your pledge cannot exceed the group goal'; END IF; SELECT (tier->>'unit_price_ngn')::numeric INTO price FROM public.supplier_offers so,jsonb_array_elements(so.price_tiers) tier WHERE so.id=offer AND (tier->>'minimum_quantity')::integer<=goal ORDER BY (tier->>'minimum_quantity')::integer DESC LIMIT 1; IF price IS NULL THEN RAISE EXCEPTION 'No group price is available'; END IF; amount:=round(price*p_quantity)::bigint; INSERT INTO public.contributions(coalition_id,user_id,quantity_units,amount_ngn,status) VALUES(p_coalition_id,auth.uid(),p_quantity,amount,'pledged') ON CONFLICT(coalition_id,user_id) DO UPDATE SET quantity_units=EXCLUDED.quantity_units,amount_ngn=EXCLUDED.amount_ngn,status='pledged',updated_at=now() WHERE public.contributions.status='pledged'; IF NOT FOUND THEN RAISE EXCEPTION 'Received contributions cannot be changed'; END IF; RETURN jsonb_build_object('unit_price_ngn',price,'amount_ngn',amount); END; $$;
REVOKE ALL ON FUNCTION public.pledge_group_contribution(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pledge_group_contribution(uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_group_contribution_received(p_contribution_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF; UPDATE public.contributions co SET status='received',updated_at=now() FROM public.coalitions c WHERE co.id=p_contribution_id AND c.id=co.coalition_id AND c.leader_id=auth.uid() AND c.status='fundraising'; IF NOT FOUND THEN RAISE EXCEPTION 'Only the elected leader can confirm this pledge'; END IF; RETURN true; END; $$;
REVOKE ALL ON FUNCTION public.confirm_group_contribution_received(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_group_contribution_received(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_collective_order(p_coalition_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE offer uuid; goal integer; min_qty integer; quantity integer; paid bigint; price numeric; order_id uuid; BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF; SELECT supplier_offer_id,target_quantity INTO offer,goal FROM public.coalitions WHERE id=p_coalition_id AND leader_id=auth.uid() AND status='fundraising' FOR UPDATE; IF offer IS NULL THEN RAISE EXCEPTION 'Only the elected leader can prepare this order'; END IF; SELECT minimum_quantity INTO min_qty FROM public.supplier_offers WHERE id=offer AND is_active; SELECT COALESCE(sum(quantity_units),0)::integer,COALESCE(sum(amount_ngn),0)::bigint INTO quantity,paid FROM public.contributions WHERE coalition_id=p_coalition_id AND status='received'; IF quantity<goal OR quantity<min_qty THEN RAISE EXCEPTION 'Confirm enough contributions to reach the group goal'; END IF; SELECT (tier->>'unit_price_ngn')::numeric INTO price FROM public.supplier_offers so,jsonb_array_elements(so.price_tiers) tier WHERE so.id=offer AND (tier->>'minimum_quantity')::integer<=quantity ORDER BY (tier->>'minimum_quantity')::integer DESC LIMIT 1; IF price IS NULL OR paid<round(price*quantity)::bigint THEN RAISE EXCEPTION 'Confirmed contributions do not yet cover the group price'; END IF; INSERT INTO public.collective_orders(coalition_id,supplier_offer_id,quantity_units,unit_price_ngn,total_amount_ngn,status) VALUES(p_coalition_id,offer,quantity,round(price)::bigint,round(price*quantity)::bigint,'awaiting_payment') RETURNING id INTO order_id; UPDATE public.coalitions SET status='order_submitted' WHERE id=p_coalition_id; RETURN order_id; END; $$;
REVOKE ALL ON FUNCTION public.submit_collective_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_collective_order(uuid) TO authenticated;

CREATE INDEX coalition_members_by_user ON public.coalition_members(user_id,coalition_id);
CREATE INDEX coalitions_by_status_created ON public.coalitions(status,created_at DESC);
CREATE INDEX offers_by_product ON public.supplier_offers(product_id,is_active);

INSERT INTO public.sellers(id,business_name,location,rating,review_count) VALUES ('11111111-1111-4111-8111-111111111111','Mile 12 Market Co-op','Mile 12, Lagos',4.8,216),('11111111-1111-4111-8111-111111111112','Ikeja Wholesale Hub','Ikeja, Lagos',4.7,143);
INSERT INTO public.products(id,name,category,unit_label,image_key,description,retail_price_ngn,is_featured) VALUES
('22222222-2222-4222-8222-222222222221','Long-grain parboiled rice','Grains & staples','10 kg bag','rice','Premium local-market staple, sourced in bulk from trusted wholesalers.',85000,true),
('22222222-2222-4222-8222-222222222222','Honey beans','Grains & staples','5 kg bag','beans','Clean, sorted beans for the whole household.',28000,true),
('22222222-2222-4222-8222-222222222223','Red palm oil','Cooking essentials','5 L keg','palm-oil','Rich, locally sourced palm oil in a sealed food-grade keg.',28500,true),
('22222222-2222-4222-8222-222222222224','Instant noodles','Pantry essentials','40-pack carton','noodles','Family-size carton of popular quick-cooking noodles.',18000,false);
INSERT INTO public.supplier_offers(id,product_id,seller_id,minimum_quantity,price_tiers,estimated_delivery_days) VALUES
('33333333-3333-4333-8333-333333333331','22222222-2222-4222-8222-222222222221','11111111-1111-4111-8111-111111111111',5,'[{"minimum_quantity":5,"unit_price_ngn":72000},{"minimum_quantity":10,"unit_price_ngn":69000}]',2),
('33333333-3333-4333-8333-333333333332','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111',4,'[{"minimum_quantity":4,"unit_price_ngn":23500},{"minimum_quantity":8,"unit_price_ngn":21000}]',2),
('33333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222223','11111111-1111-4111-8111-111111111112',4,'[{"minimum_quantity":4,"unit_price_ngn":23500},{"minimum_quantity":8,"unit_price_ngn":21000}]',3),
('33333333-3333-4333-8333-333333333334','22222222-2222-4222-8222-222222222224','11111111-1111-4111-8111-111111111112',10,'[{"minimum_quantity":10,"unit_price_ngn":14500},{"minimum_quantity":20,"unit_price_ngn":12800}]',2);
INSERT INTO public.coalitions(id,title,community_name,product_id,supplier_offer_id,target_quantity) VALUES
('44444444-4444-4444-8444-444444444441','Rice for the block','Yaba neighbours','22222222-2222-4222-8222-222222222221','33333333-3333-4333-8333-333333333331',5),
('44444444-4444-4444-8444-444444444442','Beans in bulk','Surulere community','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333332',4),
('44444444-4444-4444-8444-444444444443','Palm oil together','Ikeja neighbours','22222222-2222-4222-8222-222222222223','33333333-3333-4333-8333-333333333333',4);