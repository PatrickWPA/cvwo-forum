import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, CircularProgress, Stack, Typography } from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import PostCard from "../components/PostCard";
import type { Post } from "../types";

function MyPostsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      return;
    }
    apiRequest<Post[]>("/me/posts")
      .then(setPosts)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your posts"))
      .finally(() => setIsLoading(false));
  }, [user]);

  function handlePostUpdated(updated: Post) {
    setPosts((current) => current.map((p) => (p.id === updated.id ? updated : p)));
  }

  function handlePostDeleted(postId: number) {
    setPosts((current) => current.filter((p) => p.id !== postId));
  }

  if (isAuthLoading) {
    return <CircularProgress />;
  }

  if (!user) {
    return (
      <Alert severity="info">
        Please <RouterLink to="/login">log in</RouterLink> to see your posts.
      </Alert>
    );
  }

  return (
    <>
      <Typography variant="h4" gutterBottom>
        My posts
      </Typography>

      {isLoading && <CircularProgress />}

      {error && <Alert severity="error">{error}</Alert>}

      {!isLoading && !error && posts.length === 0 && (
        <Typography color="text.secondary">
          You haven't written any posts yet. <RouterLink to="/">Browse topics</RouterLink> to get started.
        </Typography>
      )}

      <Stack spacing={2}>
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onUpdated={handlePostUpdated}
            onDeleted={handlePostDeleted}
            showTopic
          />
        ))}
      </Stack>
    </>
  );
}

export default MyPostsPage;