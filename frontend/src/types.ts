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
export type Post = {
  id: number;
  topic_id: number;
  topic_name: string;
  user_id: number;
  username: string;
  title: string;
  content: string;
  comment_count: number;
  like_count: number;
  dislike_count: number;
  my_vote: -1 | 0 | 1;
  pinned_comment_id: number | null;
  created_at: string;
  updated_at: string | null;
};
export type PostComment = {
  id: number;
  post_id: number;
  parent_id: number | null;
  user_id: number;
  username: string;
  content: string;
  created_at: string;
  updated_at: string | null;
};