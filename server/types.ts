export type Role = 'viewer' | 'editor';
export type Access = 'owner' | Role;

export interface User { id: string; name: string; email: string; color: string; }
export interface Share { userId: string; role: Role; }
export interface DocVersion {
  id: string; createdAt: string; title: string;
  content: unknown; text: string; byUserId: string;
}
export interface Doc {
  id: string; title: string; content: unknown; text: string;
  ownerId: string; shares: Share[];
  createdAt: string; updatedAt: string; versions: DocVersion[];
}
export interface Db { users: User[]; docs: Doc[]; }
