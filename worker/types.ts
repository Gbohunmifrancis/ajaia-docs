export type Role = 'viewer' | 'editor';
export type Access = 'owner' | Role;

export interface Env {
  DB: D1Database;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  color: string;
}

export interface DocumentRow {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  plain_text: string;
  version: number;
  source_filename: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}
