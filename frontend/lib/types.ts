export type Profile = { id: string; email: string; username: string; bio: string };
export type Repository = {
  id: string; owner_id: string; name: string; description: string;
  visibility: string; created_at: string; updated_at: string;
};
export type Role = "OWNER" | "COLLABORATOR" | "VIEWER";
export type Member = { user_id: string; role: Role };
export type Invitation = { id: string; repository_id: string; role: Exclude<Role, "OWNER">; status: string };
export type Strategy = {
  id: string; repository_id: string; name: string; description: string;
  execution_type: "DSL" | "PYTHON"; created_at: string;
};
export type Dataset = {
  id: string; symbol: string; timeframe: string; row_count: number;
  start: string; end: string; created_at: string;
};
export type Job = {
  id: string; repository_id: string | null; version_id: string; dataset_id: string;
  status: "PENDING" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  created_at: string; error_code: string | null;
};
export type ApiErrorBody = {
  error?: { code: string; message: string; field_errors: { field: string; message: string }[]; request_id: string | null };
};
