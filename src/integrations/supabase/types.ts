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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      groceries: {
        Row: {
          aisle_category: string | null
          created_at: string | null
          id: string
          is_purchased: boolean | null
          item_name: string
          notes: string | null
          quantity: string | null
          requested_by: string | null
        }
        ComputedFields: never
        Insert: {
          aisle_category?: string | null
          created_at?: string | null
          id?: string
          is_purchased?: boolean | null
          item_name: string
          notes?: string | null
          quantity?: string | null
          requested_by?: string | null
        }
        Update: {
          aisle_category?: string | null
          created_at?: string | null
          id?: string
          is_purchased?: boolean | null
          item_name?: string
          notes?: string | null
          quantity?: string | null
          requested_by?: string | null
        }
        Relationships: []
      }
      meal_plan: {
        Row: {
          created_at: string | null
          day_of_week: string
          id: string
          meal_title: string
          recipe_id: string | null
          requested_by: string | null
          status: string | null
          votes: string[] | null
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          day_of_week: string
          id?: string
          meal_title: string
          recipe_id?: string | null
          requested_by?: string | null
          status?: string | null
          votes?: string[] | null
          week_start_date?: string
        }
        Update: {
          created_at?: string | null
          day_of_week?: string
          id?: string
          meal_title?: string
          recipe_id?: string | null
          requested_by?: string | null
          status?: string | null
          votes?: string[] | null
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plan_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_templates: {
        Row: {
          created_at: string | null
          id: string
          meals: NonNullable<Json>
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          meals?: NonNullable<Json>
          template_name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          meals?: NonNullable<Json>
          template_name?: string
        }
        Relationships: []
      }
      pantry: {
        Row: {
          category: string | null
          expiration_date: string | null
          id: string
          item_name: string
          quantity: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          expiration_date?: string | null
          id?: string
          item_name: string
          quantity?: string | null
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          expiration_date?: string | null
          id?: string
          item_name?: string
          quantity?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      purchase_history: {
        Row: {
          aisle_category: string | null
          created_at: string | null
          id: string
          item_name: string
          price: number | null
          purchased_date: string | null
          receipt_url: string | null
          store_name: string | null
        }
        ComputedFields: never
        Insert: {
          aisle_category?: string | null
          created_at?: string | null
          id?: string
          item_name: string
          price?: number | null
          purchased_date?: string | null
          receipt_url?: string | null
          store_name?: string | null
        }
        Update: {
          aisle_category?: string | null
          created_at?: string | null
          id?: string
          item_name?: string
          price?: number | null
          purchased_date?: string | null
          receipt_url?: string | null
          store_name?: string | null
        }
        Relationships: []
      }
      recipes: {
        Row: {
          created_at: string | null
          id: string
          ingredients: NonNullable<Json>
          instructions: string | null
          is_favorite: boolean | null
          nutrition_tags: Json | null
          pdf_url: string | null
          prep_time_mins: number | null
          rating: number | null
          source: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          ingredients?: NonNullable<Json>
          instructions?: string | null
          is_favorite?: boolean | null
          nutrition_tags?: Json | null
          pdf_url?: string | null
          prep_time_mins?: number | null
          rating?: number | null
          source?: string | null
          title: string
        }
        Update: {
          created_at?: string | null
          id?: string
          ingredients?: NonNullable<Json>
          instructions?: string | null
          is_favorite?: boolean | null
          nutrition_tags?: Json | null
          pdf_url?: string | null
          prep_time_mins?: number | null
          rating?: number | null
          source?: string | null
          title?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
