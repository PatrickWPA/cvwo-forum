package models

import "time"

// Comment represents a row in the comments table, plus the author's username.
type Comment struct {
	ID        int        `json:"id"`
	PostID    int        `json:"post_id"`
	ParentID  *int       `json:"parent_id"`
	UserID    int        `json:"user_id"`
	Username  string     `json:"username"`
	Content   string     `json:"content"`
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt *time.Time `json:"updated_at"`
}
