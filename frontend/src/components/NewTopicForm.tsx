import { useState } from "react";
import type { FormEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from "@mui/material";
import { apiRequest } from "../api";
import type { Topic } from "../types";

type NewTopicFormProps = {
  existingTopics: Topic[];
  onCreated: (topic: Topic) => void;
};

const MAX_SUGGESTIONS = 5;

// NewTopicForm lets a logged-in user create a topic,
// and suggests similar existing topics to avoid duplicates.
function NewTopicForm({ existingTopics, onCreated }: NewTopicFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const query = name.trim().toLowerCase();
  const suggestions =
    query.length >= 2
      ? existingTopics
          .filter((topic) => topic.name.toLowerCase().includes(query))
          .slice(0, MAX_SUGGESTIONS)
      : [];
  const exactMatch = suggestions.find((topic) => topic.name.toLowerCase() === query);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const topic = await apiRequest<Topic>("/topics", {
        method: "POST",
        body: JSON.stringify({ name, description }),
      });
      onCreated(topic);
      setName("");
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Start a new topic
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        <TextField
          label="Topic name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          helperText="2 to 50 characters"
          required
          fullWidth
          margin="dense"
          slotProps={{ htmlInput: { minLength: 2, maxLength: 50 } }}
        />

        {suggestions.length > 0 && (
          <Box sx={{ mt: 1, mb: 1 }}>
            <Typography variant="body2" color={exactMatch ? "error" : "text.secondary"}>
              {exactMatch
                ? `"${exactMatch.name}" already exists. Join the discussion there instead?`
                : "Similar topics already exist. Join one instead?"}
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: "wrap" }}>
              {suggestions.map((topic) => (
                <Chip
                  key={topic.id}
                  label={`${topic.name} (${topic.post_count} ${topic.post_count === 1 ? "post" : "posts"})`}
                  component={RouterLink}
                  to={`/topics/${topic.id}`}
                  clickable
                  variant="outlined"
                />
              ))}
            </Stack>
          </Box>
        )}

        <TextField
          label="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          fullWidth
          margin="dense"
          multiline
          minRows={2}
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
        <Button type="submit" variant="contained" sx={{ mt: 1 }} disabled={isSubmitting}>
          {isSubmitting ? "Creating..." : "Create topic"}
        </Button>
      </Box>
    </Paper>
  );
}

export default NewTopicForm;