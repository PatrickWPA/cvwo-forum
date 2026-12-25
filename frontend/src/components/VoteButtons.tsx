import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import ThumbUpIcon from "@mui/icons-material/ThumbUp";
import ThumbUpOutlinedIcon from "@mui/icons-material/ThumbUpOutlined";
import ThumbDownIcon from "@mui/icons-material/ThumbDown";
import ThumbDownOutlinedIcon from "@mui/icons-material/ThumbDownOutlined";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import type { Post } from "../types";

type VoteButtonsProps = {
  post: Post;
  onUpdated: (post: Post) => void;
};

// VoteButtons shows like and dislike buttons with their counts.
// Clicking the same button again removes the vote. Guests are sent to log in.
function VoteButtons({ post, onUpdated }: VoteButtonsProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isVoting, setIsVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function vote(value: 1 | -1) {
    if (!user) {
      navigate("/login");
      return;
    }
    const newValue = post.my_vote === value ? 0 : value;

    setError(null);
    setIsVoting(true);
    try {
      const updated = await apiRequest<Post>(`/posts/${post.id}/vote`, {
        method: "POST",
        body: JSON.stringify({ value: newValue }),
      });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your vote");
    } finally {
      setIsVoting(false);
    }
  }

  const liked = post.my_vote === 1;
  const disliked = post.my_vote === -1;

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
      <Tooltip title={!user ? "Log in to vote" : liked ? "Remove like" : "Like"}>
        <span>
          <IconButton
            size="small"
            color={liked ? "primary" : "default"}
            onClick={() => vote(1)}
            disabled={isVoting}
            aria-label="Like"
          >
            {liked ? <ThumbUpIcon fontSize="small" /> : <ThumbUpOutlinedIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 16 }}>
        {post.like_count}
      </Typography>

      <Tooltip title={!user ? "Log in to vote" : disliked ? "Remove dislike" : "Dislike"}>
        <span>
          <IconButton
            size="small"
            color={disliked ? "error" : "default"}
            onClick={() => vote(-1)}
            disabled={isVoting}
            aria-label="Dislike"
          >
            {disliked ? <ThumbDownIcon fontSize="small" /> : <ThumbDownOutlinedIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 16 }}>
        {post.dislike_count}
      </Typography>

      {error && (
        <Typography variant="body2" color="error" sx={{ ml: 1 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

export default VoteButtons;