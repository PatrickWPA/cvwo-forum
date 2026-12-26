import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import CommentCard from "../components/CommentCard";
import ReplyForm from "../components/ReplyForm";
import VoteButtons from "../components/VoteButtons";
import { formatDate } from "../format";
import type { Post, PostComment } from "../types";

type ReplyTarget = {
  threadId: number;
  commentId: number;
  username: string;
};

function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newComment, setNewComment] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<Post>(`/posts/${id}`),
      apiRequest<PostComment[]>(`/posts/${id}/comments`),
    ])
      .then(([loadedPost, loadedComments]) => {
        setPost(loadedPost);
        setComments(loadedComments);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load this post"))
      .finally(() => setIsLoading(false));
  }, [id]);

  function changeCommentCount(change: number) {
    setPost((current) =>
      current ? { ...current, comment_count: current.comment_count + change } : current,
    );
  }

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCommentError(null);
    setIsSubmitting(true);
    try {
      const created = await apiRequest<PostComment>(`/posts/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: newComment }),
      });
      setComments((current) => [...current, created]);
      changeCommentCount(1);
      setNewComment("");
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReplyCreated(reply: PostComment) {
    setComments((current) => [...current, reply]);
    changeCommentCount(1);
    setReplyTarget(null);
  }

  function handleCommentUpdated(updated: PostComment) {
    setComments((current) => current.map((cm) => (cm.id === updated.id ? updated : cm)));
  }

  function handleCommentDeleted(commentId: number) {
    // Deleting a top-level comment also deletes its replies on the server.
    const removedCount = comments.filter(
      (cm) => cm.id === commentId || cm.parent_id === commentId,
    ).length;
    setComments((current) =>
      current.filter((cm) => cm.id !== commentId && cm.parent_id !== commentId),
    );
    changeCommentCount(-removedCount);
    // The database clears the pin when a pinned comment is deleted, so match that here.
    setPost((current) =>
      current && current.pinned_comment_id === commentId
        ? { ...current, pinned_comment_id: null }
        : current,
    );
  }

  // Pins the comment, or unpins it if it is already the pinned one.
  async function handleTogglePin(commentId: number) {
    if (!post) return;
    setPinError(null);
    const newPinnedId = post.pinned_comment_id === commentId ? null : commentId;
    try {
      const updated = await apiRequest<Post>(`/posts/${post.id}/pin`, {
        method: "PUT",
        body: JSON.stringify({ comment_id: newPinnedId }),
      });
      setPost(updated);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  if (isLoading) {
    return <CircularProgress />;
  }

  if (error || !post) {
    return (
      <>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error ?? "Post not found"}
        </Alert>
        <Link component={RouterLink} to="/">
          ← Back to all topics
        </Link>
      </>
    );
  }

  // Only the post's author sees the Pin buttons (the backend checks this too).
  const isPostAuthor = user?.id === post.user_id;
  const pinnedId = post.pinned_comment_id;

  // Top-level comments, oldest first, with the pinned one moved to the top.
  const topLevelComments = comments
    .filter((cm) => cm.parent_id === null)
    .sort((a, b) => Number(b.id === pinnedId) - Number(a.id === pinnedId));
  const repliesTo = (commentId: number) => comments.filter((cm) => cm.parent_id === commentId);

  return (
    <>
      <Link component={RouterLink} to={`/topics/${post.topic_id}`} underline="hover">
        ← Back to topic
      </Link>

      <Paper variant="outlined" sx={{ p: 3, mt: 2, mb: 3 }}>
        <Typography variant="h5">{post.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          by {post.username} · {formatDate(post.created_at)}
          {post.updated_at && " (edited)"}
        </Typography>
        <Typography sx={{ whiteSpace: "pre-wrap" }}>{post.content}</Typography>
        <Box sx={{ mt: 2 }}>
          <VoteButtons post={post} onUpdated={setPost} />
        </Box>
      </Paper>

      <Typography variant="h6" gutterBottom>
        {post.comment_count} {post.comment_count === 1 ? "comment" : "comments"}
      </Typography>

      {user ? (
        <Box component="form" onSubmit={handleAddComment} sx={{ mb: 3 }}>
          {commentError && (
            <Alert severity="error" sx={{ mb: 1 }}>
              {commentError}
            </Alert>
          )}
          <TextField
            label="Add a comment"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            required
            fullWidth
            multiline
            minRows={2}
            slotProps={{ htmlInput: { maxLength: 2000 } }}
          />
          <Button type="submit" variant="contained" sx={{ mt: 1 }} disabled={isSubmitting}>
            {isSubmitting ? "Posting..." : "Comment"}
          </Button>
        </Box>
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          <RouterLink to="/login">Log in</RouterLink> or <RouterLink to="/register">register</RouterLink>{" "}
          to join the conversation.
        </Alert>
      )}

      {pinError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setPinError(null)}>
          {pinError}
        </Alert>
      )}

      {topLevelComments.length === 0 && (
        <Typography color="text.secondary">No comments yet. Be the first to reply!</Typography>
      )}

      <Stack spacing={1.5}>
        {topLevelComments.map((comment) => (
          <Box key={comment.id}>
            <CommentCard
              comment={comment}
              onUpdated={handleCommentUpdated}
              onDeleted={handleCommentDeleted}
              onReply={() =>
                setReplyTarget({ threadId: comment.id, commentId: comment.id, username: comment.username })
              }
              isPinned={comment.id === pinnedId}
              onTogglePin={isPostAuthor ? () => handleTogglePin(comment.id) : undefined}
            />

            <Stack spacing={1} sx={{ ml: { xs: 2, sm: 4 }, mt: 1, pl: 2, borderLeft: 2, borderColor: "divider" }}>
              {repliesTo(comment.id).map((reply) => (
                <CommentCard
                  key={reply.id}
                  comment={reply}
                  onUpdated={handleCommentUpdated}
                  onDeleted={handleCommentDeleted}
                  onReply={() =>
                    setReplyTarget({ threadId: comment.id, commentId: reply.id, username: reply.username })
                  }
                />
              ))}

              {replyTarget?.threadId === comment.id && (
                <ReplyForm
                  postId={post.id}
                  parentId={replyTarget.commentId}
                  replyingTo={replyTarget.username}
                  onCreated={handleReplyCreated}
                  onCancel={() => setReplyTarget(null)}
                />
              )}
            </Stack>
          </Box>
        ))}
      </Stack>
    </>
  );
}

export default PostPage;