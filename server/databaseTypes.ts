export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          business_name: string;
          bank_balance: number;
          balance_prompt_date: string | null;
          balance_confirmed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          business_name?: string;
          bank_balance?: number;
          balance_prompt_date?: string | null;
          balance_confirmed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          business_name?: string;
          bank_balance?: number;
          balance_prompt_date?: string | null;
          balance_confirmed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cheques: {
        Row: {
          id: string;
          user_id: string;
          cheque_number: string;
          payee_name: string;
          amount: number;
          issue_date: string;
          cheque_date: string;
          status: 'pending' | 'cleared' | 'bounced' | 'cancelled';
          notes: string;
          photo_data_url: string | null;
          photo_name: string | null;
          has_photo: boolean | null;
          cleared_date: string | null;
          bounce_reason: string | null;
          bounce_date: string | null;
          operation_id: string | null;
          archived_at: string | null;
          void_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          cheque_number: string;
          payee_name: string;
          amount: number;
          issue_date: string;
          cheque_date: string;
          status: 'pending' | 'cleared' | 'bounced' | 'cancelled';
          notes?: string;
          photo_data_url?: string | null;
          photo_name?: string | null;
          cleared_date?: string | null;
          bounce_reason?: string | null;
          bounce_date?: string | null;
          operation_id?: string | null;
          archived_at?: string | null;
          void_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          cheque_number?: string;
          payee_name?: string;
          amount?: number;
          issue_date?: string;
          cheque_date?: string;
          status?: 'pending' | 'cleared' | 'bounced' | 'cancelled';
          notes?: string;
          photo_data_url?: string | null;
          photo_name?: string | null;
          cleared_date?: string | null;
          bounce_reason?: string | null;
          bounce_date?: string | null;
          operation_id?: string | null;
          archived_at?: string | null;
          void_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cheque_events: {
        Row: {
          id: string;
          cheque_id: string;
          user_id: string;
          actor_id: string;
          action: 'created' | 'updated' | 'cleared' | 'bounced' | 'cancelled' | 'archived';
          reason: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          cheque_id: string;
          user_id: string;
          actor_id: string;
          action: 'created' | 'updated' | 'cleared' | 'bounced' | 'cancelled' | 'archived';
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          cheque_id?: string;
          user_id?: string;
          actor_id?: string;
          action?: 'created' | 'updated' | 'cleared' | 'bounced' | 'cancelled' | 'archived';
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_ledger_summary: {
        Args: {
          p_today: string;
          p_selected_date?: string | null;
        };
        Returns: Json;
      };
      save_cheque_with_event: {
        Args: {
          p_existing_id?: string | null;
          p_expected_updated_at?: string | null;
          p_operation_id?: string | null;
          p_cheque_number?: string | null;
          p_payee_name?: string | null;
          p_amount?: number | null;
          p_issue_date?: string | null;
          p_cheque_date?: string | null;
          p_status?: string;
          p_notes?: string;
          p_preserve_existing_photo?: boolean;
          p_photo_data_url?: string | null;
          p_photo_name?: string | null;
          p_cleared_date?: string | null;
          p_bounce_date?: string | null;
          p_bounce_reason?: string | null;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      bulk_transition_cheques: {
        Args: {
          p_items: Json;
          p_status: string;
          p_cleared_date?: string | null;
          p_bounce_date?: string | null;
          p_bounce_reason?: string | null;
          p_reason?: string | null;
          p_require_pending?: boolean;
          p_deduct_from_balance?: boolean;
        };
        Returns: Json;
      };
      archive_cheque_with_event: {
        Args: {
          p_cheque_id: string;
          p_expected_updated_at?: string | null;
          p_void_reason?: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
