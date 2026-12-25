import { useState } from "react";
import type { FormEvent } from "react";
import { Alert, Box, Button, TextField } from "@mui/material";
import { apiRequest } from "../api";
import type { PostComment } from "../types";

type ReplyFormProps = {
  postId: number;
  parentId: number;
  replyingTo: string;
  onCreated: (reply: PostComment) => void;
  onCancel: () => void;
};

// ReplyForm is a small inline form for replying to a comment.
function ReplyForm({ postId, parentId, replyingTo, onCreated, onCancel }: ReplyFormProps) {
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const reply = await apiRequest<PostComment>(`/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content, parent_id: parentId }),
      });
      onCreated(reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mt: 1 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {error}
        </Alert>
      )}
      <TextField
        label={`Reply to ${replyingTo}`}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        fullWidth
        size="small"
        multiline
        minRows={2}
        autoFocus
        slotProps={{ htmlInput: { maxLength: 2000 } }}
      />
      <Box sx={{ mt: 1, display: "flex", gap: 1 }}>
        <Button type="submit" size="small" variant="contained" disabled={isSubmitting}>
          {isSubmitting ? "Replying..." : "Reply"}
        </Button>
        <Button size="small" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
      </Box>
    </Box>
  );
}

export default ReplyForm;