import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, CircularProgress, Stack, Typography } from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import NewTopicForm from "../components/NewTopicForm";
import TopicCard from "../components/TopicCard";
import type { Topic } from "../types";

function sortByName(topics: Topic[]): Topic[] {
  return [...topics].sort((a, b) => a.name.localeCompare(b.name));
}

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
    setTopics((current) => sortByName([...current, newTopic]));
  }

  function handleTopicUpdated(updated: Topic) {
    setTopics((current) => sortByName(current.map((t) => (t.id === updated.id ? updated : t))));
  }

  function handleTopicDeleted(topicId: number) {
    setTopics((current) => current.filter((t) => t.id !== topicId));
  }

  return (
    <>
      <Typography variant="h4" gutterBottom>
        Topics
      </Typography>

      {user ? (
        <NewTopicForm existingTopics={topics} onCreated={handleTopicCreated} />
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
          <TopicCard
            key={topic.id}
            topic={topic}
            onUpdated={handleTopicUpdated}
            onDeleted={handleTopicDeleted}
          />
        ))}
      </Stack>
    </>
  );
}

export default HomePage;