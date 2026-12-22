import { useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate } from "../format";
import type { PostComment } from "../types";

type CommentCardProps = {
  comment: PostComment;
  onUpdated: (comment: PostComment) => void;
  onDeleted: (commentId: number) => void;
};

// CommentCard shows one comment, with Edit and Delete buttons for its author.
function CommentCard({ comment, onUpdated, onDeleted }: CommentCardProps) {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [content, setContent] = useState(comment.content);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Mirrors the backend rule: only the author may edit or delete a comment.
  const isAuthor = user?.id === comment.user_id;

  function startEditing() {
    setContent(comment.content);
    setError(null);
    setIsEditing(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await apiRequest<PostComment>(`/comments/${comment.id}`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      });
      onUpdated(updated);
      setIsEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setIsSubmitting(true);
    try {
      await apiRequest<null>(`/comments/${comment.id}`, { method: "DELETE" });
      onDeleted(comment.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setIsConfirmingDelete(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {error}
        </Alert>
      )}

      {isEditing ? (
        <Box component="form" onSubmit={handleSave}>
          <TextField
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            fullWidth
            multiline
            minRows={2}
            slotProps={{ htmlInput: { maxLength: 2000 } }}
          />
          <Box sx={{ mt: 1, display: "flex", gap: 1 }}>
            <Button type="submit" size="small" variant="contained" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save"}
            </Button>
            <Button size="small" onClick={() => setIsEditing(false)} disabled={isSubmitting}>
              Cancel
            </Button>
          </Box>
        </Box>
      ) : (
        <>
          <Typography sx={{ whiteSpace: "pre-wrap" }}>{comment.content}</Typography>
          <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
              {comment.username} · {formatDate(comment.created_at)}
              {comment.updated_at && " (edited)"}
            </Typography>
            {isAuthor && (
              <>
                <Button size="small" onClick={startEditing}>
                  Edit
                </Button>
                <Button size="small" color="error" onClick={() => setIsConfirmingDelete(true)}>
                  Delete
                </Button>
              </>
            )}
          </Box>
        </>
      )}

      <Dialog open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)}>
        <DialogTitle>Delete this comment?</DialogTitle>
        <DialogContent>
          <DialogContentText>This cannot be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsConfirmingDelete(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={handleDelete} disabled={isSubmitting}>
            {isSubmitting ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}

export default CommentCard;