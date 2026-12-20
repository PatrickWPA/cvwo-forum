export type User = {
  id: number;
  username: string;
  is_admin: boolean;
  created_at: string;
};

export type LoginResponse = {
  token: string;
  user: User;
};

export type Topic = {
  id: number;
  name: string;
  description: string | null;
  user_id: number;
  username: string;
  post_count: number;
  created_at: string;
};