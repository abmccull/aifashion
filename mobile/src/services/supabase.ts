import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
import { config, isDevelopment } from '../config/environment';

// Create Supabase client with secure configuration
export const supabase = createClient(config.supabase.url, config.supabase.anonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Enhanced security settings
    flowType: 'pkce', // Use PKCE flow for better security
    debug: isDevelopment && config.features.debugMode,
  },
  realtime: {
    // Only enable realtime in production or when explicitly needed
    params: {
      eventsPerSecond: 10, // Rate limit for security
    },
  },
  global: {
    headers: {
      'X-Client-Info': `${config.app.name}/${config.app.version}`,
      ...(isDevelopment && { 'X-Environment': 'development' }),
    },
  },
});

// Database table types aligned with fashion try-on schema
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          email: string | null;
          display_name: string | null;
          height_cm: number | null;
          gender_presentation: string | null;
          style_prefs: any;
          onboarding_completed: boolean;
          content_filtering: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email?: string | null;
          display_name?: string | null;
          height_cm?: number | null;
          gender_presentation?: string | null;
          style_prefs?: any;
          onboarding_completed?: boolean;
          content_filtering?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          email?: string | null;
          display_name?: string | null;
          height_cm?: number | null;
          gender_presentation?: string | null;
          style_prefs?: any;
          onboarding_completed?: boolean;
          content_filtering?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          status: 'active' | 'canceled' | 'expired' | 'pending';
          platform: 'ios' | 'android' | 'web';
          product_id: string;
          latest_receipt: string | null;
          original_transaction_id: string | null;
          price_amount: number | null;
          price_currency: string;
          renews_at: string | null;
          canceled_at: string | null;
          trial_ends_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          status?: 'active' | 'canceled' | 'expired' | 'pending';
          platform: 'ios' | 'android' | 'web';
          product_id: string;
          latest_receipt?: string | null;
          original_transaction_id?: string | null;
          price_amount?: number | null;
          price_currency?: string;
          renews_at?: string | null;
          canceled_at?: string | null;
          trial_ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          status?: 'active' | 'canceled' | 'expired' | 'pending';
          platform?: 'ios' | 'android' | 'web';
          product_id?: string;
          latest_receipt?: string | null;
          original_transaction_id?: string | null;
          price_amount?: number | null;
          price_currency?: string;
          renews_at?: string | null;
          canceled_at?: string | null;
          trial_ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      base_looks: {
        Row: {
          id: string;
          user_id: string;
          name: string | null;
          image_url: string;
          thumbnail_url: string | null;
          mask_url: string | null;
          pose_meta: any;
          body_measurements: any;
          is_primary: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name?: string | null;
          image_url: string;
          thumbnail_url?: string | null;
          mask_url?: string | null;
          pose_meta?: any;
          body_measurements?: any;
          is_primary?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string | null;
          image_url?: string;
          thumbnail_url?: string | null;
          mask_url?: string | null;
          pose_meta?: any;
          body_measurements?: any;
          is_primary?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      wardrobe_items: {
        Row: {
          id: string;
          user_id: string;
          name: string | null;
          image_url: string;
          thumbnail_url: string | null;
          processed_url: string | null;
          type: 'shirt' | 'pants' | 'dress' | 'jacket' | 'shoes' | 'accessory' | 'other';
          color: string | null;
          brand: string | null;
          size: string | null;
          price: number | null;
          source: string | null;
          product_url: string | null;
          metadata: any;
          is_favorite: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name?: string | null;
          image_url: string;
          thumbnail_url?: string | null;
          processed_url?: string | null;
          type?: 'shirt' | 'pants' | 'dress' | 'jacket' | 'shoes' | 'accessory' | 'other';
          color?: string | null;
          brand?: string | null;
          size?: string | null;
          price?: number | null;
          source?: string | null;
          product_url?: string | null;
          metadata?: any;
          is_favorite?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string | null;
          image_url?: string;
          thumbnail_url?: string | null;
          processed_url?: string | null;
          type?: 'shirt' | 'pants' | 'dress' | 'jacket' | 'shoes' | 'accessory' | 'other';
          color?: string | null;
          brand?: string | null;
          size?: string | null;
          price?: number | null;
          source?: string | null;
          product_url?: string | null;
          metadata?: any;
          is_favorite?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      renders: {
        Row: {
          id: string;
          user_id: string;
          base_look_id: string | null;
          wardrobe_item_id: string | null;
          status: 'pending' | 'processing' | 'completed' | 'failed' | 'canceled';
          queue_position: number | null;
          started_at: string | null;
          completed_at: string | null;
          output_url: string | null;
          thumbnail_url: string | null;
          variations: any;
          prompt: string | null;
          settings: any;
          metadata: any;
          compute_ms: number | null;
          error_code: string | null;
          error_message: string | null;
          retry_count: number;
          is_favorite: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          base_look_id?: string | null;
          wardrobe_item_id?: string | null;
          status?: 'pending' | 'processing' | 'completed' | 'failed' | 'canceled';
          queue_position?: number | null;
          started_at?: string | null;
          completed_at?: string | null;
          output_url?: string | null;
          thumbnail_url?: string | null;
          variations?: any;
          prompt?: string | null;
          settings?: any;
          metadata?: any;
          compute_ms?: number | null;
          error_code?: string | null;
          error_message?: string | null;
          retry_count?: number;
          is_favorite?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          base_look_id?: string | null;
          wardrobe_item_id?: string | null;
          status?: 'pending' | 'processing' | 'completed' | 'failed' | 'canceled';
          queue_position?: number | null;
          started_at?: string | null;
          completed_at?: string | null;
          output_url?: string | null;
          thumbnail_url?: string | null;
          variations?: any;
          prompt?: string | null;
          settings?: any;
          metadata?: any;
          compute_ms?: number | null;
          error_code?: string | null;
          error_message?: string | null;
          retry_count?: number;
          is_favorite?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      credits_log: {
        Row: {
          id: string;
          user_id: string;
          render_id: string | null;
          reason: string;
          delta: number;
          balance_after: number;
          metadata: any;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          render_id?: string | null;
          reason: string;
          delta: number;
          balance_after: number;
          metadata?: any;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          render_id?: string | null;
          reason?: string;
          delta?: number;
          balance_after?: number;
          metadata?: any;
          created_at?: string;
        };
      };
      collections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          cover_image_url: string | null;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          cover_image_url?: string | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          cover_image_url?: string | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      user_preferences: {
        Row: {
          id: string;
          user_id: string;
          notifications_enabled: boolean;
          email_marketing: boolean;
          push_notifications: boolean;
          render_quality: string;
          auto_save_renders: boolean;
          preferred_background: string;
          language: string;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          notifications_enabled?: boolean;
          email_marketing?: boolean;
          push_notifications?: boolean;
          render_quality?: string;
          auto_save_renders?: boolean;
          preferred_background?: string;
          language?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          notifications_enabled?: boolean;
          email_marketing?: boolean;
          push_notifications?: boolean;
          render_quality?: string;
          auto_save_renders?: boolean;
          preferred_background?: string;
          language?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
    Views: {
      user_stats: {
        Row: {
          user_id: string;
          display_name: string | null;
          height_cm: number | null;
          joined_at: string;
          subscription_status: 'active' | 'canceled' | 'expired' | 'pending' | 'free';
          subscription_platform: 'ios' | 'android' | 'web' | null;
          renews_at: string | null;
          base_looks_count: number;
          wardrobe_items_count: number;
          renders_completed: number;
          renders_24h: number;
          credit_balance: number;
          has_active_subscription: boolean;
        };
      };
    };
    Functions: {
      check_user_credits: {
        Args: { p_user_id: string };
        Returns: number;
      };
      consume_credits: {
        Args: { 
          p_user_id: string;
          p_render_id: string;
          p_amount: number;
          p_reason: string;
        };
        Returns: boolean;
      };
      has_active_subscription: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      check_render_limit: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      subscription_status: 'active' | 'canceled' | 'expired' | 'pending';
      subscription_platform: 'ios' | 'android' | 'web';
      render_status: 'pending' | 'processing' | 'completed' | 'failed' | 'canceled';
      wardrobe_item_type: 'shirt' | 'pants' | 'dress' | 'jacket' | 'shoes' | 'accessory' | 'other';
    };
  };
}