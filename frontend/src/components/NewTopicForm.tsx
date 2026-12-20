import { useState } from "react";
import type { FormEvent } from "react";
import { Alert, Box, Button, Paper, TextField, Typography } from "@mui/material";
import { apiRequest } from "../api";
import type { Topic } from "../types";

type NewTopicFormProps = {
  onCreated: (topic: Topic) => void;
};

// NewTopicForm lets a logged-in user create a topic.
function NewTopicForm({ onCreated }: NewTopicFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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