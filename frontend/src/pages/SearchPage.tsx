import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, CircularProgress, Stack, Typography } from "@mui/material";
import { apiRequest } from "../api";
import PostCard from "../components/PostCard";
import type { Post } from "../types";

type SearchResult = {
  query: string;
  posts: Post[];
  error: string | null;
};

function SearchPage() {
  const [searchParams] = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const [result, setResult] = useState<SearchResult | null>(null);

  useEffect(() => {
    if (query.length < 2) {
      return;
    }
    let isCancelled = false;
    apiRequest<Post[]>(`/search?q=${encodeURIComponent(query)}`)
      .then((posts) => {
        if (!isCancelled) setResult({ query, posts, error: null });
      })
      .catch((err) => {
        if (!isCancelled) {
          setResult({ query, posts: [], error: err instanceof Error ? err.message : "Search failed" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [query]);

  function handlePostUpdated(updated: Post) {
    setResult((current) =>
      current && { ...current, posts: current.posts.map((p) => (p.id === updated.id ? updated : p)) },
    );
  }

  function handlePostDeleted(postId: number) {
    setResult((current) =>
      current && { ...current, posts: current.posts.filter((p) => p.id !== postId) },
    );
  }

  if (query.length < 2) {
    return <Alert severity="info">Type at least 2 characters in the search box to search posts.</Alert>;
  }

  const isLoading = result?.query !== query;

  return (
    <>
      <Typography variant="h4" gutterBottom>
        Results for "{query}"
      </Typography>

      {isLoading && <CircularProgress />}

      {!isLoading && result.error && <Alert severity="error">{result.error}</Alert>}

      {!isLoading && !result.error && result.posts.length === 0 && (
        <Typography color="text.secondary">
          No posts match "{query}". Try a different word.
        </Typography>
      )}

      {!isLoading && (
        <Stack spacing={2}>
          {result.posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onUpdated={handlePostUpdated}
              onDeleted={handlePostDeleted}
              showTopic
            />
          ))}
        </Stack>
      )}
    </>
  );
}

export default SearchPage;