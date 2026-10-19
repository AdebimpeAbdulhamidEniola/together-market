export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      coalition_members: {
        Row: {
          coalition_id: string
          id: string
          joined_at: string
          user_id: string
        }
        Insert: {
          coalition_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          coalition_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coalition_members_coalition_id_fkey"
            columns: ["coalition_id"]
            isOneToOne: false
            referencedRelation: "coalitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coalition_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      coalitions: {
        Row: {
          community_name: string
          contribution_deadline: string
          created_at: string
          id: string
          leader_id: string | null
          member_count: number
          owner_id: string | null
          product_id: string
          status: string
          supplier_offer_id: string
          target_quantity: number
          title: string
        }
        Insert: {
          community_name: string
          contribution_deadline?: string
          created_at?: string
          id?: string
          leader_id?: string | null
          member_count?: number
          owner_id?: string | null
          product_id: string
          status?: string
          supplier_offer_id: string
          target_quantity: number
          title: string
        }
        Update: {
          community_name?: string
          contribution_deadline?: string
          created_at?: string
          id?: string
          leader_id?: string | null
          member_count?: number
          owner_id?: string | null
          product_id?: string
          status?: string
          supplier_offer_id?: string
          target_quantity?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "coalitions_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "coalitions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "coalitions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coalitions_supplier_offer_id_fkey"
            columns: ["supplier_offer_id"]
            isOneToOne: false
            referencedRelation: "supplier_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      collective_orders: {
        Row: {
          coalition_id: string
          created_at: string
          id: string
          quantity_units: number
          status: string
          supplier_offer_id: string
          total_amount_ngn: number
          unit_price_ngn: number
        }
        Insert: {
          coalition_id: string
          created_at?: string
          id?: string
          quantity_units: number
          status?: string
          supplier_offer_id: string
          total_amount_ngn: number
          unit_price_ngn: number
        }
        Update: {
          coalition_id?: string
          created_at?: string
          id?: string
          quantity_units?: number
          status?: string
          supplier_offer_id?: string
          total_amount_ngn?: number
          unit_price_ngn?: number
        }
        Relationships: [
          {
            foreignKeyName: "collective_orders_coalition_id_fkey"
            columns: ["coalition_id"]
            isOneToOne: true
            referencedRelation: "coalitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collective_orders_supplier_offer_id_fkey"
            columns: ["supplier_offer_id"]
            isOneToOne: false
            referencedRelation: "supplier_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      contributions: {
        Row: {
          amount_ngn: number
          coalition_id: string
          created_at: string
          id: string
          quantity_units: number
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_ngn: number
          coalition_id: string
          created_at?: string
          id?: string
          quantity_units: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_ngn?: number
          coalition_id?: string
          created_at?: string
          id?: string
          quantity_units?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contributions_coalition_id_fkey"
            columns: ["coalition_id"]
            isOneToOne: false
            referencedRelation: "coalitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contributions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      leader_votes: {
        Row: {
          candidate_id: string
          coalition_id: string
          created_at: string
          id: string
          voter_id: string
        }
        Insert: {
          candidate_id: string
          coalition_id: string
          created_at?: string
          id?: string
          voter_id: string
        }
        Update: {
          candidate_id?: string
          coalition_id?: string
          created_at?: string
          id?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leader_votes_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "leader_votes_coalition_id_fkey"
            columns: ["coalition_id"]
            isOneToOne: false
            referencedRelation: "coalitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leader_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      products: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          image_key: string
          is_active: boolean
          is_featured: boolean
          name: string
          retail_price_ngn: number
          unit_label: string
        }
        Insert: {
          category: string
          created_at?: string
          description?: string
          id?: string
          image_key: string
          is_active?: boolean
          is_featured?: boolean
          name: string
          retail_price_ngn: number
          unit_label: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_key?: string
          is_active?: boolean
          is_featured?: boolean
          name?: string
          retail_price_ngn?: number
          unit_label?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          display_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          display_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          display_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sellers: {
        Row: {
          business_name: string
          created_at: string
          id: string
          is_active: boolean
          location: string
          rating: number
          review_count: number
        }
        Insert: {
          business_name: string
          created_at?: string
          id?: string
          is_active?: boolean
          location: string
          rating?: number
          review_count?: number
        }
        Update: {
          business_name?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location?: string
          rating?: number
          review_count?: number
        }
        Relationships: []
      }
      supplier_offers: {
        Row: {
          created_at: string
          estimated_delivery_days: number
          id: string
          is_active: boolean
          minimum_quantity: number
          price_tiers: Json
          product_id: string
          seller_id: string
        }
        Insert: {
          created_at?: string
          estimated_delivery_days?: number
          id?: string
          is_active?: boolean
          minimum_quantity: number
          price_tiers: Json
          product_id: string
          seller_id: string
        }
        Update: {
          created_at?: string
          estimated_delivery_days?: number
          id?: string
          is_active?: boolean
          minimum_quantity?: number
          price_tiers?: Json
          product_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_offers_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cast_coalition_leader_vote: {
        Args: { p_candidate_id: string; p_coalition_id: string }
        Returns: string
      }
      confirm_group_contribution_received: {
        Args: { p_contribution_id: string }
        Returns: boolean
      }
      create_buyer_coalition: {
        Args: {
          p_community_name: string
          p_product_id: string
          p_supplier_offer_id: string
          p_target_quantity: number
          p_title: string
        }
        Returns: string
      }
      is_coalition_member: {
        Args: { p_coalition_id: string }
        Returns: boolean
      }
      join_buyer_coalition: {
        Args: { p_coalition_id: string }
        Returns: boolean
      }
      pledge_group_contribution: {
        Args: { p_coalition_id: string; p_quantity: number }
        Returns: Json
      }
      submit_collective_order: {
        Args: { p_coalition_id: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
