package handlers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/PatrickWPA/cvwo-forum/backend/middleware"
	"github.com/PatrickWPA/cvwo-forum/backend/models"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TopicHandler handles creating, reading, updating and deleting topics.
type TopicHandler struct {
	DB *pgxpool.Pool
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

type topicRequest struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

// CreateTopic creates a new topic owned by the logged-in user.
func (h *TopicHandler) CreateTopic(c *gin.Context) {
	userID := c.GetInt(middleware.UserIDKey)

	var req topicRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	name := strings.TrimSpace(req.Name)
	if len(name) < 2 || len(name) > 50 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Topic name must be 2 to 50 characters"})
		return
	}

	description := strings.TrimSpace(req.Description)
	if len(description) > 500 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Description must be 500 characters or fewer"})
		return
	}
	var descriptionValue *string
	if description != "" {
		descriptionValue = &description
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
