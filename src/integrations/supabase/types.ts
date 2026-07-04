export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      companies: {
        Row: {
          address: string | null;
          created_at: string;
          currency: string;
          deleted_at: string | null;
          email: string | null;
          financial_year_start: string;
          gst_number: string | null;
          id: string;
          name: string;
          owner_id: string;
          pan_number: string | null;
          phone: string | null;
          state: string | null;
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          created_at?: string;
          currency?: string;
          deleted_at?: string | null;
          email?: string | null;
          financial_year_start?: string;
          gst_number?: string | null;
          id?: string;
          name: string;
          owner_id: string;
          pan_number?: string | null;
          phone?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          currency?: string;
          deleted_at?: string | null;
          email?: string | null;
          financial_year_start?: string;
          gst_number?: string | null;
          id?: string;
          name?: string;
          owner_id?: string;
          pan_number?: string | null;
          phone?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          billing_address: string | null;
          company_id: string;
          created_at: string;
          created_by: string;
          credit_limit: number;
          deleted_at: string | null;
          email: string | null;
          gst_number: string | null;
          id: string;
          is_active: boolean;
          name: string;
          notes: string | null;
          opening_balance: number;
          pan_number: string | null;
          phone: string | null;
          shipping_address: string | null;
          state: string | null;
          state_code: string | null;
          updated_at: string;
        };
        Insert: {
          billing_address?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string;
          credit_limit?: number;
          deleted_at?: string | null;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          notes?: string | null;
          opening_balance?: number;
          pan_number?: string | null;
          phone?: string | null;
          shipping_address?: string | null;
          state?: string | null;
          state_code?: string | null;
          updated_at?: string;
        };
        Update: {
          billing_address?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          credit_limit?: number;
          deleted_at?: string | null;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          notes?: string | null;
          opening_balance?: number;
          pan_number?: string | null;
          phone?: string | null;
          shipping_address?: string | null;
          state?: string | null;
          state_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_groups: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          is_system: boolean;
          name: string;
          nature: Database["public"]["Enums"]["ledger_nature"];
          parent_id: string | null;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          name: string;
          nature: Database["public"]["Enums"]["ledger_nature"];
          parent_id?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          name?: string;
          nature?: Database["public"]["Enums"]["ledger_nature"];
          parent_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_groups_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_groups_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "ledger_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      ledgers: {
        Row: {
          bank_account_no: string | null;
          bank_name: string | null;
          company_id: string;
          created_at: string;
          customer_id: string | null;
          group_id: string;
          id: string;
          ifsc: string | null;
          is_system: boolean;
          name: string;
          notes: string | null;
          opening_balance: number;
          opening_balance_type: string;
          supplier_id: string | null;
          updated_at: string;
        };
        Insert: {
          bank_account_no?: string | null;
          bank_name?: string | null;
          company_id: string;
          created_at?: string;
          customer_id?: string | null;
          group_id: string;
          id?: string;
          ifsc?: string | null;
          is_system?: boolean;
          name: string;
          notes?: string | null;
          opening_balance?: number;
          opening_balance_type?: string;
          supplier_id?: string | null;
          updated_at?: string;
        };
        Update: {
          bank_account_no?: string | null;
          bank_name?: string | null;
          company_id?: string;
          created_at?: string;
          customer_id?: string | null;
          group_id?: string;
          id?: string;
          ifsc?: string | null;
          is_system?: boolean;
          name?: string;
          notes?: string | null;
          opening_balance?: number;
          opening_balance_type?: string;
          supplier_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ledgers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledgers_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledgers_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "ledger_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledgers_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string;
          current_stock: number;
          deleted_at: string | null;
          description: string | null;
          gst_rate: number;
          hsn_code: string | null;
          id: string;
          is_active: boolean;
          name: string;
          opening_stock: number;
          product_type: Database["public"]["Enums"]["product_type"];
          purchase_price: number;
          reorder_level: number;
          sac_code: string | null;
          sale_price: number;
          sku: string;
          unit: string;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string;
          current_stock?: number;
          deleted_at?: string | null;
          description?: string | null;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          opening_stock?: number;
          product_type?: Database["public"]["Enums"]["product_type"];
          purchase_price?: number;
          reorder_level?: number;
          sac_code?: string | null;
          sale_price?: number;
          sku: string;
          unit?: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string;
          current_stock?: number;
          deleted_at?: string | null;
          description?: string | null;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          opening_stock?: number;
          product_type?: Database["public"]["Enums"]["product_type"];
          purchase_price?: number;
          reorder_level?: number;
          sac_code?: string | null;
          sale_price?: number;
          sku?: string;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          current_company_id: string | null;
          email: string | null;
          full_name: string | null;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          current_company_id?: string | null;
          email?: string | null;
          full_name?: string | null;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          current_company_id?: string | null;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_bill_items: {
        Row: {
          bill_id: string;
          cgst: number;
          created_at: string;
          description: string;
          discount_pct: number;
          gst_rate: number;
          hsn_code: string | null;
          id: string;
          igst: number;
          line_total: number;
          product_id: string | null;
          quantity: number;
          rate: number;
          sgst: number;
          sort_order: number;
          taxable_amount: number;
          unit: string;
        };
        Insert: {
          bill_id: string;
          cgst?: number;
          created_at?: string;
          description: string;
          discount_pct?: number;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          igst?: number;
          line_total?: number;
          product_id?: string | null;
          quantity?: number;
          rate?: number;
          sgst?: number;
          sort_order?: number;
          taxable_amount?: number;
          unit?: string;
        };
        Update: {
          bill_id?: string;
          cgst?: number;
          created_at?: string;
          description?: string;
          discount_pct?: number;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          igst?: number;
          line_total?: number;
          product_id?: string | null;
          quantity?: number;
          rate?: number;
          sgst?: number;
          sort_order?: number;
          taxable_amount?: number;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_bill_items_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "purchase_bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_bill_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_bills: {
        Row: {
          bill_date: string;
          bill_no: string;
          bill_no_seq: number;
          cgst_total: number;
          company_id: string;
          created_at: string;
          created_by: string;
          deleted_at: string | null;
          discount_total: number;
          due_date: string | null;
          id: string;
          igst_total: number;
          notes: string | null;
          place_of_supply: string | null;
          round_off: number;
          sgst_total: number;
          status: Database["public"]["Enums"]["doc_status"];
          subtotal: number;
          supplier_id: string;
          supplier_invoice_no: string | null;
          total: number;
          updated_at: string;
        };
        Insert: {
          bill_date?: string;
          bill_no: string;
          bill_no_seq: number;
          cgst_total?: number;
          company_id: string;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          discount_total?: number;
          due_date?: string | null;
          id?: string;
          igst_total?: number;
          notes?: string | null;
          place_of_supply?: string | null;
          round_off?: number;
          sgst_total?: number;
          status?: Database["public"]["Enums"]["doc_status"];
          subtotal?: number;
          supplier_id: string;
          supplier_invoice_no?: string | null;
          total?: number;
          updated_at?: string;
        };
        Update: {
          bill_date?: string;
          bill_no?: string;
          bill_no_seq?: number;
          cgst_total?: number;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          discount_total?: number;
          due_date?: string | null;
          id?: string;
          igst_total?: number;
          notes?: string | null;
          place_of_supply?: string | null;
          round_off?: number;
          sgst_total?: number;
          status?: Database["public"]["Enums"]["doc_status"];
          subtotal?: number;
          supplier_id?: string;
          supplier_invoice_no?: string | null;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_bills_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      sales_invoice_items: {
        Row: {
          cgst: number;
          created_at: string;
          description: string;
          discount_pct: number;
          gst_rate: number;
          hsn_code: string | null;
          id: string;
          igst: number;
          invoice_id: string;
          line_total: number;
          product_id: string | null;
          quantity: number;
          rate: number;
          sgst: number;
          sort_order: number;
          taxable_amount: number;
          unit: string;
        };
        Insert: {
          cgst?: number;
          created_at?: string;
          description: string;
          discount_pct?: number;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          igst?: number;
          invoice_id: string;
          line_total?: number;
          product_id?: string | null;
          quantity?: number;
          rate?: number;
          sgst?: number;
          sort_order?: number;
          taxable_amount?: number;
          unit?: string;
        };
        Update: {
          cgst?: number;
          created_at?: string;
          description?: string;
          discount_pct?: number;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          igst?: number;
          invoice_id?: string;
          line_total?: number;
          product_id?: string | null;
          quantity?: number;
          rate?: number;
          sgst?: number;
          sort_order?: number;
          taxable_amount?: number;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "sales_invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_invoice_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      sales_invoices: {
        Row: {
          cgst_total: number;
          company_id: string;
          created_at: string;
          created_by: string;
          customer_id: string;
          deleted_at: string | null;
          discount_total: number;
          due_date: string | null;
          id: string;
          igst_total: number;
          invoice_date: string;
          invoice_no: string;
          invoice_no_seq: number;
          notes: string | null;
          place_of_supply: string | null;
          round_off: number;
          sgst_total: number;
          status: Database["public"]["Enums"]["doc_status"];
          subtotal: number;
          total: number;
          updated_at: string;
        };
        Insert: {
          cgst_total?: number;
          company_id: string;
          created_at?: string;
          created_by?: string;
          customer_id: string;
          deleted_at?: string | null;
          discount_total?: number;
          due_date?: string | null;
          id?: string;
          igst_total?: number;
          invoice_date?: string;
          invoice_no: string;
          invoice_no_seq: number;
          notes?: string | null;
          place_of_supply?: string | null;
          round_off?: number;
          sgst_total?: number;
          status?: Database["public"]["Enums"]["doc_status"];
          subtotal?: number;
          total?: number;
          updated_at?: string;
        };
        Update: {
          cgst_total?: number;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          customer_id?: string;
          deleted_at?: string | null;
          discount_total?: number;
          due_date?: string | null;
          id?: string;
          igst_total?: number;
          invoice_date?: string;
          invoice_no?: string;
          invoice_no_seq?: number;
          notes?: string | null;
          place_of_supply?: string | null;
          round_off?: number;
          sgst_total?: number;
          status?: Database["public"]["Enums"]["doc_status"];
          subtotal?: number;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_invoices_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_invoices_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string;
          id: string;
          movement_date: string;
          movement_type: Database["public"]["Enums"]["stock_movement_type"];
          notes: string | null;
          product_id: string;
          quantity: number;
          reference: string | null;
          unit_cost: number;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          movement_date?: string;
          movement_type: Database["public"]["Enums"]["stock_movement_type"];
          notes?: string | null;
          product_id: string;
          quantity: number;
          reference?: string | null;
          unit_cost?: number;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          movement_date?: string;
          movement_type?: Database["public"]["Enums"]["stock_movement_type"];
          notes?: string | null;
          product_id?: string;
          quantity?: number;
          reference?: string | null;
          unit_cost?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          billing_address: string | null;
          company_id: string;
          created_at: string;
          created_by: string;
          deleted_at: string | null;
          email: string | null;
          gst_number: string | null;
          id: string;
          is_active: boolean;
          name: string;
          notes: string | null;
          opening_balance: number;
          pan_number: string | null;
          payment_terms_days: number;
          phone: string | null;
          state: string | null;
          state_code: string | null;
          updated_at: string;
        };
        Insert: {
          billing_address?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          notes?: string | null;
          opening_balance?: number;
          pan_number?: string | null;
          payment_terms_days?: number;
          phone?: string | null;
          state?: string | null;
          state_code?: string | null;
          updated_at?: string;
        };
        Update: {
          billing_address?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          notes?: string | null;
          opening_balance?: number;
          pan_number?: string | null;
          payment_terms_days?: number;
          phone?: string | null;
          state?: string | null;
          state_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "suppliers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          company_id: string | null;
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      voucher_entries: {
        Row: {
          created_at: string;
          credit: number;
          debit: number;
          id: string;
          ledger_id: string;
          line_no: number;
          narration: string | null;
          voucher_id: string;
        };
        Insert: {
          created_at?: string;
          credit?: number;
          debit?: number;
          id?: string;
          ledger_id: string;
          line_no?: number;
          narration?: string | null;
          voucher_id: string;
        };
        Update: {
          created_at?: string;
          credit?: number;
          debit?: number;
          id?: string;
          ledger_id?: string;
          line_no?: number;
          narration?: string | null;
          voucher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voucher_entries_ledger_id_fkey";
            columns: ["ledger_id"];
            isOneToOne: false;
            referencedRelation: "ledgers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voucher_entries_voucher_id_fkey";
            columns: ["voucher_id"];
            isOneToOne: false;
            referencedRelation: "vouchers";
            referencedColumns: ["id"];
          },
        ];
      };
      vouchers: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          narration: string | null;
          reference: string | null;
          source_bill_id: string | null;
          source_invoice_id: string | null;
          status: Database["public"]["Enums"]["doc_status"];
          total_amount: number;
          updated_at: string;
          voucher_date: string;
          voucher_no: string;
          voucher_no_seq: number;
          voucher_type: Database["public"]["Enums"]["voucher_type"];
        };
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          narration?: string | null;
          reference?: string | null;
          source_bill_id?: string | null;
          source_invoice_id?: string | null;
          status?: Database["public"]["Enums"]["doc_status"];
          total_amount?: number;
          updated_at?: string;
          voucher_date?: string;
          voucher_no: string;
          voucher_no_seq?: number;
          voucher_type: Database["public"]["Enums"]["voucher_type"];
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          narration?: string | null;
          reference?: string | null;
          source_bill_id?: string | null;
          source_invoice_id?: string | null;
          status?: Database["public"]["Enums"]["doc_status"];
          total_amount?: number;
          updated_at?: string;
          voucher_date?: string;
          voucher_no?: string;
          voucher_no_seq?: number;
          voucher_type?: Database["public"]["Enums"]["voucher_type"];
        };
        Relationships: [
          {
            foreignKeyName: "vouchers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vouchers_source_bill_id_fkey";
            columns: ["source_bill_id"];
            isOneToOne: false;
            referencedRelation: "purchase_bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vouchers_source_invoice_id_fkey";
            columns: ["source_invoice_id"];
            isOneToOne: false;
            referencedRelation: "sales_invoices";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_company_access: {
        Args: { _company_id: string; _user_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _company_id: string;
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_super_admin: { Args: { _user_id: string }; Returns: boolean };
    };
    Enums: {
      app_role:
        | "super_admin"
        | "company_owner"
        | "accountant"
        | "sales_executive"
        | "inventory_manager";
      doc_status: "draft" | "posted" | "cancelled";
      ledger_nature: "assets" | "liabilities" | "income" | "expense" | "equity";
      product_type: "goods" | "service";
      stock_movement_type:
        | "opening"
        | "purchase"
        | "sale"
        | "adjustment"
        | "return_in"
        | "return_out";
      voucher_type: "journal" | "payment" | "receipt" | "contra" | "sales" | "purchase";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "super_admin",
        "company_owner",
        "accountant",
        "sales_executive",
        "inventory_manager",
      ],
      doc_status: ["draft", "posted", "cancelled"],
      ledger_nature: ["assets", "liabilities", "income", "expense", "equity"],
      product_type: ["goods", "service"],
      stock_movement_type: ["opening", "purchase", "sale", "adjustment", "return_in", "return_out"],
      voucher_type: ["journal", "payment", "receipt", "contra", "sales", "purchase"],
    },
  },
} as const;
