export type FolderSummary = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type CourseSummary = {
  id: string;
  name: string;
  description: string;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
};
