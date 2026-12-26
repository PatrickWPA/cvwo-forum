package main

import (
	"log"
	"os"

	"github.com/PatrickWPA/cvwo-forum/backend/database"
	"github.com/PatrickWPA/cvwo-forum/backend/handlers"
	"github.com/PatrickWPA/cvwo-forum/backend/middleware"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main() {
	// .env is optional: on your laptop it holds the settings, while in Docker
	// (and later online) the settings come from real environment variables instead.
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		log.Fatal("JWT_SECRET is not set")
	}

	dbPool, err := database.Connect()
	if err != nil {
		log.Fatal(err)
	}
	defer dbPool.Close()
	log.Println("Connected to the database")

	router := gin.Default()

	// The website allowed to call this API. Online, FRONTEND_URL is set to the
	// real frontend address; on your laptop it falls back to the Vite dev server.
	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:5173"
	}

	router.Use(cors.New(cors.Config{
		AllowOrigins: []string{frontendURL},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE"},
		AllowHeaders: []string{"Content-Type", "Authorization"},
	}))

	router.GET("/api/ping", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"message": "pong",
		})
	})

	router.GET("/api/db-check", func(c *gin.Context) {
		if err := dbPool.Ping(c.Request.Context()); err != nil {
			c.JSON(500, gin.H{"database": "not connected", "error": err.Error()})
			return
		}
		c.JSON(200, gin.H{"database": "connected"})
	})

	authHandler := &handlers.AuthHandler{DB: dbPool, JWTSecret: jwtSecret}
	router.POST("/api/register", authHandler.Register)
	router.POST("/api/login", authHandler.Login)
	topicHandler := &handlers.TopicHandler{DB: dbPool}
	router.GET("/api/topics", topicHandler.ListTopics)
	router.GET("/api/topics/:id", topicHandler.GetTopic)

	postHandler := &handlers.PostHandler{DB: dbPool}
	router.GET("/api/topics/:id/posts", middleware.OptionalAuth(jwtSecret), postHandler.ListPosts)
	router.GET("/api/posts/:id", middleware.OptionalAuth(jwtSecret), postHandler.GetPost)
	router.GET("/api/search", middleware.OptionalAuth(jwtSecret), postHandler.SearchPosts)

	commentHandler := &handlers.CommentHandler{DB: dbPool}
	router.GET("/api/posts/:id/comments", commentHandler.ListComments)
	protected := router.Group("/api")
	protected.Use(middleware.RequireAuth(jwtSecret))
	protected.GET("/me", authHandler.Me)
	protected.GET("/me/posts", postHandler.ListMyPosts)
	protected.POST("/topics", topicHandler.CreateTopic)
	protected.PUT("/topics/:id", topicHandler.UpdateTopic)
	protected.DELETE("/topics/:id", topicHandler.DeleteTopic)
	protected.POST("/topics/:id/posts", postHandler.CreatePost)
	protected.PUT("/posts/:id", postHandler.UpdatePost)
	protected.DELETE("/posts/:id", postHandler.DeletePost)
	protected.POST("/posts/:id/vote", postHandler.VotePost)
	protected.PUT("/posts/:id/pin", postHandler.PinComment)
	protected.POST("/posts/:id/comments", commentHandler.CreateComment)
	protected.PUT("/comments/:id", commentHandler.UpdateComment)
	protected.DELETE("/comments/:id", commentHandler.DeleteComment)

	router.Run(":8080")
}
