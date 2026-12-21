import { useState } from "react";
import type { FormEvent } from "react";
import { Alert, Box, Button, Paper, TextField, Typography } from "@mui/material";
import { apiRequest } from "../api";
import type { Post } from "../types";

type NewPostFormProps = {
  topicId: number;
  onCreated: (post: Post) => void;
};

// NewPostForm lets a logged-in user write a post in a topic.
function NewPostForm({ topicId, onCreated }: NewPostFormProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const post = await apiRequest<Post>(`/topics/${topicId}/posts`, {
        method: "POST",
        body: JSON.stringify({ title, content }),
      });
      onCreated(post);
      setTitle("");
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Write a post
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        <TextField
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          helperText="3 to 200 characters"
          required
          fullWidth
          margin="dense"
          slotProps={{ htmlInput: { minLength: 3, maxLength: 200 } }}
        />
        <TextField
          label="What's on your mind?"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          fullWidth
          margin="dense"
          multiline
          minRows={3}
          slotProps={{ htmlInput: { maxLength: 10000 } }}
        />
        <Button type="submit" variant="contained" sx={{ mt: 1 }} disabled={isSubmitting}>
          {isSubmitting ? "Posting..." : "Post"}
        </Button>
      </Box>
    </Paper>
  );
}

export default NewPostForm;