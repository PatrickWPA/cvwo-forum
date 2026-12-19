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