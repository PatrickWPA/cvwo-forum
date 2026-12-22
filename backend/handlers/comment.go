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

// CommentHandler handles creating, reading, updating and deleting comments.
type CommentHandler struct {
	DB *pgxpool.Pool
}

type commentRequest struct {
	Content string `json:"content"`
}

// commentSelect is the shared query for reading comments with their author.
const commentSelect = `
	SELECT cm.id, cm.post_id, cm.user_id, u.username, cm.content, cm.created_at, cm.updated_at
	FROM comments cm
	JOIN users u ON u.id = cm.user_id`

// scanComment copies one row from commentSelect into a Comment.
func scanComment(row pgx.Row, cm *models.Comment) error {
	return row.Scan(&cm.ID, &cm.PostID, &cm.UserID, &cm.Username, &cm.Content, &cm.CreatedAt, &cm.UpdatedAt)
}

// ListComments returns all comments on a post, oldest first.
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

// CreateComment adds a comment to a post, written by the logged-in user.
func (h *CommentHandler) CreateComment(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}
	userID := c.GetInt(middleware.UserIDKey)

	content, ok := bindCommentContent(c)
	if !ok {
		return
	}

	var commentID int
	err := h.DB.QueryRow(c.Request.Context(), `
		INSERT INTO comments (post_id, user_id, content)
		VALUES ($1, $2, $3)
		RETURNING id`,
		postID, userID, content,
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
func (h *CommentHandler) UpdateComment(c *gin.Context) {
	commentID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizeCommentChange(c, commentID) {
		return
	}

	content, ok := bindCommentContent(c)
	if !ok {
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(),
		`UPDATE comments SET content = $1, updated_at = NOW() WHERE id = $2`,
		content, commentID,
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

// bindCommentContent reads and checks the comment text from the request.
// If it is not valid, it sends a 400 response and returns false.
func bindCommentContent(c *gin.Context) (string, bool) {
	var req commentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return "", false
	}

	content := strings.TrimSpace(req.Content)
	if len(content) < 1 || len(content) > 2000 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Comment must be 1 to 2,000 characters"})
		return "", false
	}
	return content, true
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
