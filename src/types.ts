export interface User { id: string; name: string; email: string; color: string; }
export type Access = 'owner' | 'viewer' | 'editor';
export interface DocSummary {
  id: string; title: string; ownerId: string; ownerName: string; access: Access;
  createdAt: string; updatedAt: string; wordCount: number; preview: string;
}
export interface ShareInfo { userId: string; role: 'viewer' | 'editor'; name: string; email: string; }
export interface VersionInfo { id: string; createdAt: string; title: string; byName: string; }
export interface DocFull extends DocSummary {
  content: unknown; text: string; shares: ShareInfo[]; versions: VersionInfo[];
}
