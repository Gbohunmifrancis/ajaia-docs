export type Role = 'viewer' | 'editor';
export type Access = 'owner' | Role;

export interface User { id: string; name: string; email: string; color: string }

export interface DocSummary {
  id: string; title: string; access: Access; preview: string;
  owner: { id: string; name: string; color: string };
  updatedAt: string; createdAt: string; updatedByName: string | null;
  shareCount: number; sourceFilename: string | null;
}

export interface DocFull {
  id: string; title: string; content: string; version: number; access: Access;
  owner: User; shares: (User & { role: Role })[];
  wordCount: number; sourceFilename: string | null;
  createdAt: string; updatedAt: string; updatedBy: { id: string; name: string } | null;
}

export interface Person { id: string; name: string; color: string }

export interface Presence {
  version: number; updatedAt: string; updatedBy: { id: string; name: string } | null;
  access: Access; viewers: Person[]; commentsStamp: string;
}

export interface CommentReply { id: string; body: string; createdAt: string; author: Person }
export interface CommentThread extends CommentReply {
  quote: string | null; resolvedAt: string | null; resolvedByName: string | null; replies: CommentReply[];
}

export interface VersionSummary {
  id: string; version: number; title: string; createdAt: string; chars: number; author: Person | null;
}
export interface VersionFull { id: string; version: number; title: string; content: string; createdAt: string; wordCount: number }
