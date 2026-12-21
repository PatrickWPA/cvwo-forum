import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, CircularProgress, Link, Stack, Typography } from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import NewPostForm from "../components/NewPostForm";
import PostCard from "../components/PostCard";
import type { Post, Topic } from "../types";

function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<Topic>(`/topics/${id}`),
      apiRequest<Post[]>(`/topics/${id}/posts`),
    ])
      .then(([loadedTopic, loadedPosts]) => {
        setTopic(loadedTopic);
        setPosts(loadedPosts);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load this topic"))
      .finally(() => setIsLoading(false));
  }, [id]);

  function handlePostCreated(newPost: Post) {
    setPosts((current) => [newPost, ...current]);
  }

  function handlePostUpdated(updated: Post) {
    setPosts((current) => current.map((p) => (p.id === updated.id ? updated : p)));
  }

  function handlePostDeleted(postId: number) {
    setPosts((current) => current.filter((p) => p.id !== postId));
  }

  if (isLoading) {
    return <CircularProgress />;
  }

  if (error || !topic) {
    return (
      <>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error ?? "Topic not found"}
        </Alert>
        <Link component={RouterLink} to="/">
          ← Back to all topics
        </Link>
      </>
    );
  }

  return (
    <>
      <Link component={RouterLink} to="/" underline="hover">
        ← All topics
      </Link>

      <Typography variant="h4" sx={{ mt: 2 }}>
        {topic.name}
      </Typography>
      {topic.description && (
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {topic.description}
        </Typography>
      )}

      {user ? (
        <NewPostForm topicId={topic.id} onCreated={handlePostCreated} />
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          Want to join in? <RouterLink to="/login">Log in</RouterLink> or{" "}
          <RouterLink to="/register">register</RouterLink> to write a post.
        </Alert>
      )}

      {posts.length === 0 && (
        <Typography color="text.secondary">No posts yet. Start the conversation!</Typography>
      )}

      <Stack spacing={2}>
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onUpdated={handlePostUpdated}
            onDeleted={handlePostDeleted}
          />
        ))}
      </Stack>
    </>
  );
}

export default TopicPage;