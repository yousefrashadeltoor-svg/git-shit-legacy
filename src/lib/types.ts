export interface GHUser {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  name: string | null;
  company: string | null;
  blog: string | null;
  location: string | null;
  email?: string | null;
  bio: string | null;
  twitter_username?: string | null;
  hireable?: boolean | null;
  public_repos: number;
  public_gists?: number;
  followers: number;
  following: number;
  created_at: string;
  updated_at?: string;
  type?: string;
  total_private_repos?: number;
  owned_private_repos?: number;
  private_gists?: number;
  disk_usage?: number;
  plan?: { name: string; space: number; collaborators: number; private_repos: number } | null;
}

export interface GHLicense {
  key: string;
  name: string;
  spdx_id: string | null;
  url: string | null;
}

export interface GHRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  owner: { login: string; avatar_url: string; type?: string };
  html_url: string;
  description: string | null;
  fork: boolean;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  homepage: string | null;
  size: number;
  stargazers_count: number;
  watchers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  default_branch: string;
  archived: boolean;
  disabled?: boolean;
  visibility?: string;
  topics?: string[];
  has_issues: boolean;
  has_projects: boolean;
  has_wiki: boolean;
  has_downloads?: boolean;
  has_pages?: boolean;
  license: GHLicense | null;
  permissions?: { admin: boolean; push: boolean; pull: boolean; maintain?: boolean; triage?: boolean };
  allow_squash_merge?: boolean;
  allow_merge_commit?: boolean;
  allow_rebase_merge?: boolean;
  delete_branch_on_merge?: boolean;
}

export interface GHTreeEntry {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
  url?: string;
}

export interface GHTree {
  sha: string;
  url?: string;
  tree: GHTreeEntry[];
  truncated?: boolean;
}

export interface GHBlob {
  content: string;
  encoding: string;
  url?: string;
  sha: string;
  size: number;
  node_id?: string;
}

export interface GHCommitAuthor {
  name?: string;
  email?: string;
  login?: string;
  avatar_url?: string;
  date?: string;
}

export interface GHCommit {
  sha: string;
  html_url?: string;
  commit: {
    message: string;
    author: GHCommitAuthor | null;
    committer: GHCommitAuthor | null;
    tree?: { sha: string };
    comment_count?: number;
  };
  author: GHUser | null;
  committer?: GHUser | null;
  parents: { sha: string }[];
  files?: { filename: string; status: string; additions: number; deletions: number; changes: number }[];
}

export interface GHLabel {
  id: number;
  name: string;
  color: string;
  description?: string | null;
}

export interface GHIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  state_reason?: string | null;
  user: GHUser;
  labels: (GHLabel | string)[];
  assignee?: GHUser | null;
  comments: number;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  html_url: string;
  pull_request?: { url: string; merged_at?: string | null; html_url?: string };
  draft?: boolean;
  merged?: boolean;
}

export interface GHComment {
  id: number;
  body: string;
  user: GHUser;
  created_at: string;
  updated_at: string;
  html_url: string;
}

export interface GHBranch {
  name: string;
  commit: { sha: string; url?: string };
  protected?: boolean;
}

export interface GHNotification {
  id: string;
  unread: boolean;
  reason: string;
  updated_at: string;
  last_read_at?: string | null;
  subject: {
    title: string;
    url: string;
    latest_comment_url: string | null;
    type: string;
  };
  repository: { full_name: string; html_url: string; owner: { login: string }; name: string };
}

export interface GHRelease {
  id: number;
  tag_name: string;
  name: string | null;
  draft: boolean;
  prerelease: boolean;
  created_at: string;
  published_at: string | null;
  html_url: string;
  assets: { name: string; size: number; browser_download_url: string }[];
}

export interface GHFileContent {
  type: "file" | "dir" | "symlink" | "submodule";
  path: string;
  name: string;
  sha: string;
  size: number;
  content?: string;
  encoding?: string;
  download_url: string | null;
}

export interface GHEvent {
  id: string;
  type: string;
  actor: { login: string; avatar_url: string; display_login?: string };
  repo: { name: string; url: string };
  payload: Record<string, unknown>;
  created_at: string;
}

export interface GHSearchResult<T> {
  total_count: number;
  incomplete_results: boolean;
  items: T[];
}

export interface GHOrg {
  login: string;
  avatar_url: string;
  description?: string | null;
}
