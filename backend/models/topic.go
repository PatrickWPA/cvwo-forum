package models

import "time"

// Topic represents a row in the topics table, plus extra details
// that are useful to show on screen.
type Topic struct {
	ID          int       `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	UserID      int       `json:"user_id"`
	Username    string    `json:"username"`
	PostCount   int       `json:"post_count"`
	CreatedAt   time.Time `json:"created_at"`
}
