package handlers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/PatrickWPA/cvwo-forum/backend/middleware"
	"github.com/PatrickWPA/cvwo-forum/backend/models"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CommentHandler handles creating, reading, updating and deleting comments and replies.
type CommentHandler struct {
	DB *pgxpool.Pool
}

type commentRequest struct {
	Content  string `json:"content"`
	ParentID *int   `json:"parent_id"`
}

// commentSelect is the shared query for reading comments with their author.
const commentSelect = `
	SELECT cm.id, cm.post_id, cm.parent_id, cm.user_id, u.username, cm.content, cm.created_at, cm.updated_at
	FROM comments cm
	JOIN users u ON u.id = cm.user_id`

// scanComment copies one row from commentSelect into a Comment.
func scanComment(row pgx.Row, cm *models.Comment) error {
	return row.Scan(&cm.ID, &cm.PostID, &cm.ParentID, &cm.UserID, &cm.Username, &cm.Content, &cm.CreatedAt, &cm.UpdatedAt)
}

// ListComments returns all comments and replies on a post, oldest first.
// The frontend groups replies under their parent using parent_id.
func (h *CommentHandler) ListComments(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}

	var postExists bool
	if err := h.DB.QueryRow(c.Request.Context(),
		`SELECT EXISTS (SELECT 1 FROM posts WHERE id = $1)`, postID,
	).Scan(&postExists); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load comments"})
		return
	}
	if !postExists {
		c.JSON(http.StatusNotFound, gin.H{"error": "Post not found"})
		return
	}

	rows, err := h.DB.Query(c.Request.Context(),
		commentSelect+` WHERE cm.post_id = $1 ORDER BY cm.created_at ASC`, postID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load comments"})
		return
	}
	defer rows.Close()

	comments := []models.Comment{}
	for rows.Next() {
		var cm models.Comment
		if err := scanComment(rows, &cm); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load comments"})
			return
		}
		comments = append(comments, cm)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load comments"})
		return
	}

	c.JSON(http.StatusOK, comments)
}

// CreateComment adds a comment or a reply to a post, written by the logged-in user.
func (h *CommentHandler) CreateComment(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}
	userID := c.GetInt(middleware.UserIDKey)

	req, ok := bindCommentRequest(c)
	if !ok {
		return
	}

	parentID, ok := h.resolveParent(c, postID, req.ParentID)
	if !ok {
		return
	}

	var commentID int
	err := h.DB.QueryRow(c.Request.Context(), `
		INSERT INTO comments (post_id, parent_id, user_id, content)
		VALUES ($1, $2, $3, $4)
		RETURNING id`,
		postID, parentID, userID, req.Content,
	).Scan(&commentID)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			c.JSON(http.StatusNotFound, gin.H{"error": "Post not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not create comment"})
		return
	}

	comment, err := h.getComment(c, commentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load the new comment"})
		return
	}

	c.JSON(http.StatusCreated, comment)
}

// UpdateComment changes the content of the logged-in user's own comment.
// A comment cannot be moved to a different parent.
func (h *CommentHandler) UpdateComment(c *gin.Context) {
	commentID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizeCommentChange(c, commentID) {
		return
	}

	req, ok := bindCommentRequest(c)
	if !ok {
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(),
		`UPDATE comments SET content = $1, updated_at = NOW() WHERE id = $2`,
		req.Content, commentID,
	); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not update comment"})
		return
	}

	comment, err := h.getComment(c, commentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load the updated comment"})
		return
	}

	c.JSON(http.StatusOK, comment)
}

// DeleteComment removes the logged-in user's own comment.
// Replies to it are removed too, through ON DELETE CASCADE.
func (h *CommentHandler) DeleteComment(c *gin.Context) {
	commentID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizeCommentChange(c, commentID) {
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(), `DELETE FROM comments WHERE id = $1`, commentID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not delete comment"})
		return
	}

	c.Status(http.StatusNoContent)
}

// resolveParent checks the comment being replied to and returns the parent id to store.
// Replies only go one level deep: replying to a reply joins the same thread.
// It sends an error response and returns false if the parent is not valid.
func (h *CommentHandler) resolveParent(c *gin.Context, postID int, requested *int) (*int, bool) {
	if requested == nil {
		return nil, true
	}

	var parentPostID int
	var grandparentID *int
	err := h.DB.QueryRow(c.Request.Context(),
		`SELECT post_id, parent_id FROM comments WHERE id = $1`, *requested,
	).Scan(&parentPostID, &grandparentID)

	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "The comment you are replying to no longer exists"})
		return nil, false
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not check the comment you are replying to"})
		return nil, false
	}
	if parentPostID != postID {
		c.JSON(http.StatusBadRequest, gin.H{"error": "You can only reply to comments on the same post"})
		return nil, false
	}

	if grandparentID != nil {
		return grandparentID, true
	}
	return requested, true
}

// bindCommentRequest reads the request and checks the comment text.
// If it is not valid, it sends a 400 response and returns false.
func bindCommentRequest(c *gin.Context) (commentRequest, bool) {
	var req commentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return req, false
	}

	req.Content = strings.TrimSpace(req.Content)
	if len(req.Content) < 1 || len(req.Content) > 2000 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Comment must be 1 to 2,000 characters"})
		return req, false
	}
	return req, true
}

// getComment loads one comment with its author.
func (h *CommentHandler) getComment(c *gin.Context, commentID int) (models.Comment, error) {
	var cm models.Comment
	err := scanComment(h.DB.QueryRow(c.Request.Context(), commentSelect+` WHERE cm.id = $1`, commentID), &cm)
	return cm, err
}

// authorizeCommentChange makes sure the logged-in user wrote the comment.
// If not, it sends an error response and returns false.
func (h *CommentHandler) authorizeCommentChange(c *gin.Context, commentID int) bool {
	userID := c.GetInt(middleware.UserIDKey)

	var authorID int
	err := h.DB.QueryRow(c.Request.Context(),
		`SELECT user_id FROM comments WHERE id = $1`, commentID,
	).Scan(&authorID)

	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Comment not found"})
		return false
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not check permissions"})
		return false
	}
	if authorID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You can only change your own comments"})
		return false
	}
	return true
}
