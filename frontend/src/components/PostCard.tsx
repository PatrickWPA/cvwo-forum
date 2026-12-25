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
  Link,
  TextField,
  Typography,
} from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate } from "../format";
import VoteButtons from "./VoteButtons";
import type { Post } from "../types";

type PostCardProps = {
  post: Post;
  onUpdated: (post: Post) => void;
  onDeleted: (postId: number) => void;
  showTopic?: boolean;
};

// PostCard shows one post, with Edit and Delete buttons for its author.
function PostCard({ post, onUpdated, onDeleted, showTopic = false }: PostCardProps) {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(post.title);
  const [content, setContent] = useState(post.content);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Mirrors the backend rule: only the author may edit or delete a post.
  const isAuthor = user?.id === post.user_id;

  function startEditing() {
    setTitle(post.title);
    setContent(post.content);
    setError(null);
    setIsEditing(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await apiRequest<Post>(`/posts/${post.id}`, {
        method: "PUT",
        body: JSON.stringify({ title, content }),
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
      await apiRequest<null>(`/posts/${post.id}`, { method: "DELETE" });
      onDeleted(post.id);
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
              label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              fullWidth
              margin="dense"
              slotProps={{ htmlInput: { minLength: 3, maxLength: 200 } }}
            />
            <TextField
              label="Content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              fullWidth
              margin="dense"
              multiline
              minRows={3}
              slotProps={{ htmlInput: { maxLength: 10000 } }}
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
              to={`/posts/${post.id}`}
              sx={{ color: "inherit", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
            >
              {post.title}
            </Typography>
            <Typography sx={{ whiteSpace: "pre-wrap", my: 1 }}>{post.content}</Typography>
            <Typography variant="body2" color="text.secondary">
              by {post.username} · {formatDate(post.created_at)}
              {post.updated_at && " (edited)"}
              {showTopic && (
                <>
                  {" · in "}
                  <Link component={RouterLink} to={`/topics/${post.topic_id}`} underline="hover">
                    {post.topic_name}
                  </Link>
                </>
              )}
              {" · "}
              {post.comment_count} {post.comment_count === 1 ? "comment" : "comments"}
            </Typography>
          </>
        )}
      </CardContent>

      {!isEditing && (
        <CardActions>
          <VoteButtons post={post} onUpdated={onUpdated} />
          {isAuthor && (
            <Box sx={{ ml: "auto" }}>
              <Button size="small" onClick={startEditing}>
                Edit
              </Button>
              <Button size="small" color="error" onClick={() => setIsConfirmingDelete(true)}>
                Delete
              </Button>
            </Box>
          )}
        </CardActions>
      )}

      <Dialog open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)}>
        <DialogTitle>Delete this post?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {post.comment_count > 0
              ? `Its ${post.comment_count} ${post.comment_count === 1 ? "comment" : "comments"} will be deleted too. This cannot be undone.`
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

export default PostCard;