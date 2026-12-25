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

// PostHandler handles creating, reading, updating and deleting posts.
type PostHandler struct {
	DB *pgxpool.Pool
}

// postSelect is the shared query for reading posts with their author and comment count.
// postSelect is the shared query for reading posts with their topic, author and comment count.
const postSelect = `
	SELECT p.id, p.topic_id, t.name, p.user_id, u.username, p.title, p.content,
	       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id),
	       p.created_at, p.updated_at
	FROM posts p
	JOIN users u ON u.id = p.user_id
	JOIN topics t ON t.id = p.topic_id`

// scanPost copies one row from postSelect into a Post.
func scanPost(row pgx.Row, p *models.Post) error {
	return row.Scan(&p.ID, &p.TopicID, &p.TopicName, &p.UserID, &p.Username, &p.Title, &p.Content,
		&p.CommentCount, &p.CreatedAt, &p.UpdatedAt)
}

// ListPosts returns all posts in a topic, newest first.
func (h *PostHandler) ListPosts(c *gin.Context) {
	topicID, ok := parseIDParam(c)
	if !ok {
		return
	}

	var topicExists bool
	if err := h.DB.QueryRow(c.Request.Context(),
		`SELECT EXISTS (SELECT 1 FROM topics WHERE id = $1)`, topicID,
	).Scan(&topicExists); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load posts"})
		return
	}
	if !topicExists {
		c.JSON(http.StatusNotFound, gin.H{"error": "Topic not found"})
		return
	}

	rows, err := h.DB.Query(c.Request.Context(),
		postSelect+` WHERE p.topic_id = $1 ORDER BY p.created_at DESC`, topicID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load posts"})
		return
	}
	defer rows.Close()

	posts := []models.Post{}
	for rows.Next() {
		var p models.Post
		if err := scanPost(rows, &p); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load posts"})
			return
		}
		posts = append(posts, p)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load posts"})
		return
	}

	c.JSON(http.StatusOK, posts)
}

type postRequest struct {
	Title   string `json:"title"`
	Content string `json:"content"`
}

// validatePostRequest trims and checks a post's title and content.
// It returns an error message if the input is not valid.
func validatePostRequest(req postRequest) (string, string, string) {
	title := strings.TrimSpace(req.Title)
	if len(title) < 3 || len(title) > 200 {
		return "", "", "Title must be 3 to 200 characters"
	}

	content := strings.TrimSpace(req.Content)
	if len(content) < 1 || len(content) > 10000 {
		return "", "", "Content must be 1 to 10,000 characters"
	}
	return title, content, ""
}

// getPost loads one post with its author and comment count.
func (h *PostHandler) getPost(c *gin.Context, postID int) (models.Post, error) {
	var p models.Post
	err := scanPost(h.DB.QueryRow(c.Request.Context(), postSelect+` WHERE p.id = $1`, postID), &p)
	return p, err
}

// CreatePost adds a new post to a topic, written by the logged-in user.
func (h *PostHandler) CreatePost(c *gin.Context) {
	topicID, ok := parseIDParam(c)
	if !ok {
		return
	}
	userID := c.GetInt(middleware.UserIDKey)

	var req postRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	title, content, errMsg := validatePostRequest(req)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	var postID int
	err := h.DB.QueryRow(c.Request.Context(), `
		INSERT INTO posts (topic_id, user_id, title, content)
		VALUES ($1, $2, $3, $4)
		RETURNING id`,
		topicID, userID, title, content,
	).Scan(&postID)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			c.JSON(http.StatusNotFound, gin.H{"error": "Topic not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not create post"})
		return
	}

	post, err := h.getPost(c, postID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load the new post"})
		return
	}

	c.JSON(http.StatusCreated, post)
}

// authorizePostChange makes sure the logged-in user wrote the post.
// If not, it sends an error response and returns false.
func (h *PostHandler) authorizePostChange(c *gin.Context, postID int) bool {
	userID := c.GetInt(middleware.UserIDKey)

	var authorID int
	err := h.DB.QueryRow(c.Request.Context(),
		`SELECT user_id FROM posts WHERE id = $1`, postID,
	).Scan(&authorID)

	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Post not found"})
		return false
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not check permissions"})
		return false
	}
	if authorID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You can only change your own posts"})
		return false
	}
	return true
}

// UpdatePost changes the title and content of the logged-in user's own post.
func (h *PostHandler) UpdatePost(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizePostChange(c, postID) {
		return
	}

	var req postRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	title, content, errMsg := validatePostRequest(req)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(), `
		UPDATE posts
		SET title = $1, content = $2, updated_at = NOW()
		WHERE id = $3`,
		title, content, postID,
	); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not update post"})
		return
	}

	post, err := h.getPost(c, postID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load the updated post"})
		return
	}

	c.JSON(http.StatusOK, post)
}

// DeletePost removes the logged-in user's own post.
// Its comments are removed too, through ON DELETE CASCADE.
func (h *PostHandler) DeletePost(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizePostChange(c, postID) {
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(), `DELETE FROM posts WHERE id = $1`, postID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not delete post"})
		return
	}

	c.Status(http.StatusNoContent)
}

// GetPost returns a single post with its author and comment count.
func (h *PostHandler) GetPost(c *gin.Context) {
	postID, ok := parseIDParam(c)
	if !ok {
		return
	}

	post, err := h.getPost(c, postID)
	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Post not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load post"})
		return
	}

	c.JSON(http.StatusOK, post)
}

// ListMyPosts returns every post written by the logged-in user, newest first.
func (h *PostHandler) ListMyPosts(c *gin.Context) {
	userID := c.GetInt(middleware.UserIDKey)

	rows, err := h.DB.Query(c.Request.Context(),
		postSelect+` WHERE p.user_id = $1 ORDER BY p.created_at DESC`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load your posts"})
		return
	}
	defer rows.Close()

	posts := []models.Post{}
	for rows.Next() {
		var p models.Post
		if err := scanPost(rows, &p); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load your posts"})
			return
		}
		posts = append(posts, p)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load your posts"})
		return
	}

	c.JSON(http.StatusOK, posts)
}

// escapeLike makes characters that have a special meaning in SQL LIKE patterns
// (%, _ and \) match literally, so users can search for them safely.
func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// SearchPosts returns posts whose title or content contains the search text, newest first.
func (h *PostHandler) SearchPosts(c *gin.Context) {
	query := strings.TrimSpace(c.Query("q"))
	if len(query) < 2 || len(query) > 100 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Search must be 2 to 100 characters"})
		return
	}
	pattern := "%" + escapeLike(query) + "%"

	rows, err := h.DB.Query(c.Request.Context(),
		postSelect+` WHERE p.title ILIKE $1 OR p.content ILIKE $1
		             ORDER BY p.created_at DESC
		             LIMIT 50`, pattern)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not search posts"})
		return
	}
	defer rows.Close()

	posts := []models.Post{}
	for rows.Next() {
		var p models.Post
		if err := scanPost(rows, &p); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not search posts"})
			return
		}
		posts = append(posts, p)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not search posts"})
		return
	}

	c.JSON(http.StatusOK, posts)
}
