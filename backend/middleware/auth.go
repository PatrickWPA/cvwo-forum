package middleware

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

// UserIDKey is the key used to store the logged-in user's id in the request context.
const UserIDKey = "userID"

// userIDFromHeader reads and checks a "Bearer <token>" header.
// It returns the user's id and true if the token is valid.
func userIDFromHeader(authHeader, jwtSecret string) (int, bool) {
	tokenString, found := strings.CutPrefix(authHeader, "Bearer ")
	if !found || tokenString == "" {
		return 0, false
	}

	claims := &jwt.RegisteredClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims,
		func(t *jwt.Token) (any, error) {
			return []byte(jwtSecret), nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
	)
	if err != nil || !token.Valid {
		return 0, false
	}

	userID, err := strconv.Atoi(claims.Subject)
	if err != nil {
		return 0, false
	}
	return userID, true
}

// RequireAuth only lets requests with a valid token through,
// and stores the user's id for the next handler to use.
func RequireAuth(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Please log in to continue"})
			return
		}

		userID, ok := userIDFromHeader(authHeader, jwtSecret)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Your session is invalid or has expired. Please log in again"})
			return
		}

		c.Set(UserIDKey, userID)
		c.Next()
	}
}

// OptionalAuth lets every request through. If it carries a valid token,
// the user's id is stored; otherwise the request carries on as a guest.
func OptionalAuth(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if userID, ok := userIDFromHeader(c.GetHeader("Authorization"), jwtSecret); ok {
			c.Set(UserIDKey, userID)
		}
		c.Next()
	}
}
