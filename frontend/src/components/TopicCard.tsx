import { useState } from "react";
import type { FormEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import type { Topic } from "../types";

type TopicCardProps = {
  topic: Topic;
  onUpdated: (topic: Topic) => void;
  onDeleted: (topicId: number) => void;
};

// TopicCard shows one topic, with Edit and Delete buttons for users allowed to change it.
function TopicCard({ topic, onUpdated, onDeleted }: TopicCardProps) {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(topic.name);
  const [description, setDescription] = useState(topic.description ?? "");
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Mirrors the backend rules: admins any time, creators only while the topic is empty.
  const isAdmin = user?.is_admin ?? false;
  const isCreator = user?.id === topic.user_id;
  const canModify = isAdmin || (isCreator && topic.post_count === 0);

  function startEditing() {
    setName(topic.name);
    setDescription(topic.description ?? "");
    setError(null);
    setIsEditing(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await apiRequest<Topic>(`/topics/${topic.id}`, {
        method: "PUT",
        body: JSON.stringify({ name, description }),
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
      await apiRequest<null>(`/topics/${topic.id}`, { method: "DELETE" });
      onDeleted(topic.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setIsConfirmingDelete(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card variant="outlined">
      <CardContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {isEditing ? (
          <Box component="form" onSubmit={handleSave}>
            <TextField
              label="Topic name"
              value={name}
              onChange={(e) => setName(e.target.value)}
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
            <Box sx={{ mt: 1, display: "flex", gap: 1 }}>
              <Button type="submit" variant="contained" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save"}
              </Button>
              <Button onClick={() => setIsEditing(false)} disabled={isSubmitting}>
                Cancel
              </Button>
            </Box>
          </Box>
        ) : (
          <>
            <Typography
              variant="h6"
              component={RouterLink}
              to={`/topics/${topic.id}`}
              sx={{ color: "inherit", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
            >
              {topic.name}
            </Typography>
            {topic.description && (
              <Typography color="text.secondary" sx={{ mb: 1 }}>
                {topic.description}
              </Typography>
            )}
            <Typography variant="body2" color="text.secondary">
              {topic.post_count} {topic.post_count === 1 ? "post" : "posts"} · created by {topic.username}
            </Typography>
          </>
        )}
      </CardContent>

      {canModify && !isEditing && (
        <CardActions>
          <Button size="small" onClick={startEditing}>
            Edit
          </Button>
          <Button size="small" color="error" onClick={() => setIsConfirmingDelete(true)}>
            Delete
          </Button>
        </CardActions>
      )}

      <Dialog open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)}>
        <DialogTitle>Delete "{topic.name}"?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {topic.post_count > 0
              ? `This will also delete its ${topic.post_count} ${topic.post_count === 1 ? "post" : "posts"} and their comments. This cannot be undone.`
              : "This cannot be undone."}
          </DialogContentText>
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
    </Card>
  );
}

export default TopicCard;