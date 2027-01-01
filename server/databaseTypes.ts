export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.2';
  };
  public: {
    Tables: {
      cheques: {
        Row: {
          amount: number;
          bounce_date: string | null;
          bounce_reason: string | null;
          cheque_date: string;
          cheque_number: string;
          cleared_date: string | null;
          created_at: string;
          has_photo: boolean;
          id: string;
          issue_date: string;
          notes: string;
          payee_name: string;
          photo_data_url: string | null;
          photo_name: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          bounce_date?: string | null;
          bounce_reason?: string | null;
          cheque_date: string;
          cheque_number: string;
          cleared_date?: string | null;
          created_at?: string;
          id?: string;
          issue_date: string;
          notes?: string;
          payee_name: string;
          photo_data_url?: string | null;
          photo_name?: string | null;
          status: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          amount?: number;
          bounce_date?: string | null;
          bounce_reason?: string | null;
          cheque_date?: string;
          cheque_number?: string;
          cleared_date?: string | null;
          created_at?: string;
          id?: string;
          issue_date?: string;
          notes?: string;
          payee_name?: string;
          photo_data_url?: string | null;
          photo_name?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          balance_prompt_date: string | null;
          bank_balance: number;
          business_name: string;
          created_at: string;
          full_name: string;
          id: string;
          updated_at: string;
        };
        Insert: {
          balance_prompt_date?: string | null;
          bank_balance?: number;
          business_name?: string;
          created_at?: string;
          full_name?: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          balance_prompt_date?: string | null;
          bank_balance?: number;
          business_name?: string;
          created_at?: string;
          full_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
