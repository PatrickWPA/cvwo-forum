import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Card, CardContent, CircularProgress, Stack, Typography } from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import NewTopicForm from "../components/NewTopicForm";
import type { Topic } from "../types";

function HomePage() {
  const { user } = useAuth();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Topic[]>("/topics")
      .then(setTopics)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load topics"))
      .finally(() => setIsLoading(false));
  }, []);

  function handleTopicCreated(newTopic: Topic) {
    setTopics((current) =>
      [...current, newTopic].sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  return (
    <>
      <Typography variant="h4" gutterBottom>
        Topics
      </Typography>

      {user ? (
        <NewTopicForm onCreated={handleTopicCreated} />
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          Want to start a discussion? <RouterLink to="/login">Log in</RouterLink> or{" "}
          <RouterLink to="/register">register</RouterLink> to create a topic.
        </Alert>
      )}

      {isLoading && <CircularProgress />}

      {error && <Alert severity="error">{error}</Alert>}

      {!isLoading && !error && topics.length === 0 && (
        <Typography color="text.secondary">No topics yet. Be the first to create one!</Typography>
      )}

      <Stack spacing={2}>
        {topics.map((topic) => (
          <Card key={topic.id} variant="outlined">
            <CardContent>
              <Typography variant="h6">{topic.name}</Typography>
              {topic.description && (
                <Typography color="text.secondary" sx={{ mb: 1 }}>
                  {topic.description}
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary">
                {topic.post_count} {topic.post_count === 1 ? "post" : "posts"} · created by {topic.username}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </>
  );
}

export default HomePage;