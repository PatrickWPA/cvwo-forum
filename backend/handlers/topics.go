package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/PatrickWPA/cvwo-forum/backend/middleware"
	"github.com/PatrickWPA/cvwo-forum/backend/models"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TopicHandler handles creating, reading, updating and deleting topics.
type TopicHandler struct {
	DB *pgxpool.Pool
}

type topicRequest struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

// ListTopics returns every topic, with its creator's username and number of posts.
func (h *TopicHandler) ListTopics(c *gin.Context) {
	rows, err := h.DB.Query(c.Request.Context(), `
		SELECT t.id, t.name, t.description, t.user_id, u.username,
		       COUNT(p.id) AS post_count, t.created_at
		FROM topics t
		JOIN users u ON u.id = t.user_id
		LEFT JOIN posts p ON p.topic_id = t.id
		GROUP BY t.id, u.username
		ORDER BY t.name`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load topics"})
		return
	}
	defer rows.Close()

	topics := []models.Topic{}
	for rows.Next() {
		var t models.Topic
		if err := rows.Scan(&t.ID, &t.Name, &t.Description, &t.UserID, &t.Username, &t.PostCount, &t.CreatedAt); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load topics"})
			return
		}
		topics = append(topics, t)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load topics"})
		return
	}

	c.JSON(http.StatusOK, topics)
}

// CreateTopic creates a new topic owned by the logged-in user.
func (h *TopicHandler) CreateTopic(c *gin.Context) {
	userID := c.GetInt(middleware.UserIDKey)

	var req topicRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	name, descriptionValue, errMsg := validateTopicRequest(req)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	var t models.Topic
	err := h.DB.QueryRow(c.Request.Context(), `
		INSERT INTO topics (name, description, user_id)
		VALUES ($1, $2, $3)
		RETURNING id, name, description, user_id,
		          (SELECT username FROM users WHERE id = $3), created_at`,
		name, descriptionValue, userID,
	).Scan(&t.ID, &t.Name, &t.Description, &t.UserID, &t.Username, &t.CreatedAt)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{"error": "A topic with this name already exists"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not create topic"})
		return
	}

	c.JSON(http.StatusCreated, t)
}

// UpdateTopic changes a topic's name and description, following the topic rules.
func (h *TopicHandler) UpdateTopic(c *gin.Context) {
	topicID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizeTopicChange(c, topicID) {
		return
	}

	var req topicRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	name, description, errMsg := validateTopicRequest(req)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	var t models.Topic
	err := h.DB.QueryRow(c.Request.Context(), `
		UPDATE topics
		SET name = $1, description = $2
		WHERE id = $3
		RETURNING id, name, description, user_id,
		          (SELECT username FROM users WHERE id = topics.user_id),
		          (SELECT COUNT(*) FROM posts WHERE topic_id = topics.id),
		          created_at`,
		name, description, topicID,
	).Scan(&t.ID, &t.Name, &t.Description, &t.UserID, &t.Username, &t.PostCount, &t.CreatedAt)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{"error": "A topic with this name already exists"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not update topic"})
		return
	}

	c.JSON(http.StatusOK, t)
}

// DeleteTopic removes a topic, following the topic rules.
// Its posts and their comments are removed too, through ON DELETE CASCADE.
func (h *TopicHandler) DeleteTopic(c *gin.Context) {
	topicID, ok := parseIDParam(c)
	if !ok {
		return
	}
	if !h.authorizeTopicChange(c, topicID) {
		return
	}

	if _, err := h.DB.Exec(c.Request.Context(), `DELETE FROM topics WHERE id = $1`, topicID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not delete topic"})
		return
	}

	c.Status(http.StatusNoContent)
}

// validateTopicRequest trims and checks a topic's name and description.
// It returns an error message if the input is not valid.
func validateTopicRequest(req topicRequest) (string, *string, string) {
	name := strings.TrimSpace(req.Name)
	if len(name) < 2 || len(name) > 50 {
		return "", nil, "Topic name must be 2 to 50 characters"
	}

	description := strings.TrimSpace(req.Description)
	if len(description) > 500 {
		return "", nil, "Description must be 500 characters or fewer"
	}
	if description == "" {
		return name, nil, ""
	}
	return name, &description, ""
}

// parseIDParam reads the ":id" part of the URL as a positive number.
// If it is not valid, it sends a 400 response and returns false.
func parseIDParam(c *gin.Context) (int, bool) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid id"})
		return 0, false
	}
	return id, true
}

// authorizeTopicChange applies the topic rules:
// admins may change any topic; creators may change their own topic only while it has no posts.
// If the change is not allowed, it sends an error response and returns false.
func (h *TopicHandler) authorizeTopicChange(c *gin.Context, topicID int) bool {
	userID := c.GetInt(middleware.UserIDKey)

	var ownerID, postCount int
	var isAdmin bool
	err := h.DB.QueryRow(c.Request.Context(), `
		SELECT t.user_id,
		       (SELECT COUNT(*) FROM posts WHERE topic_id = t.id),
		       (SELECT is_admin FROM users WHERE id = $2)
		FROM topics t
		WHERE t.id = $1`,
		topicID, userID,
	).Scan(&ownerID, &postCount, &isAdmin)

	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Topic not found"})
		return false
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not check permissions"})
		return false
	}

	if isAdmin {
		return true
	}
	if ownerID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You can only change topics you created"})
		return false
	}
	if postCount > 0 {
		c.JSON(http.StatusForbidden, gin.H{"error": "This topic already has posts, so only an admin can change it"})
		return false
	}
	return true
}

// GetTopic returns a single topic with its creator's username and number of posts.
func (h *TopicHandler) GetTopic(c *gin.Context) {
	topicID, ok := parseIDParam(c)
	if !ok {
		return
	}

	var t models.Topic
	err := h.DB.QueryRow(c.Request.Context(), `
		SELECT t.id, t.name, t.description, t.user_id, u.username,
		       (SELECT COUNT(*) FROM posts WHERE topic_id = t.id), t.created_at
		FROM topics t
		JOIN users u ON u.id = t.user_id
		WHERE t.id = $1`,
		topicID,
	).Scan(&t.ID, &t.Name, &t.Description, &t.UserID, &t.Username, &t.PostCount, &t.CreatedAt)

	if errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Topic not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load topic"})
		return
	}

	c.JSON(http.StatusOK, t)
}
