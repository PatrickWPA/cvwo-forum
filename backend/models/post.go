package models

import "time"

// Post represents a row in the posts table, plus extra details
// that are useful to show on screen.
type Post struct {
	ID              int        `json:"id"`
	TopicID         int        `json:"topic_id"`
	TopicName       string     `json:"topic_name"`
	UserID          int        `json:"user_id"`
	Username        string     `json:"username"`
	Title           string     `json:"title"`
	Content         string     `json:"content"`
	CommentCount    int        `json:"comment_count"`
	LikeCount       int        `json:"like_count"`
	DislikeCount    int        `json:"dislike_count"`
	MyVote          int        `json:"my_vote"`
	PinnedCommentID *int       `json:"pinned_comment_id"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       *time.Time `json:"updated_at"`
}
