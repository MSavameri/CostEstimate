package main

import (
	"database/sql"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

// Admin middleware to check if user is admin
func adminMiddleware(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, exists := c.Get("userID")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
			c.Abort()
			return
		}

		var role string
		err := db.QueryRow("SELECT role FROM users WHERE id = ?", userID).Scan(&role)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify user role"})
			c.Abort()
			return
		}

		if role != "admin" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Admin privileges required"})
			c.Abort()
			return
		}

		c.Next()
	}
}

// Get all users (admin only)
func getUsersHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		rows, err := db.Query(`
			SELECT id, username, email, role, created_at
			FROM users
			ORDER BY created_at DESC
		`)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get users"})
			return
		}
		defer rows.Close()

		var users []User
		for rows.Next() {
			var user User
			if err := rows.Scan(&user.ID, &user.Username, &user.Email, &user.Role, &user.CreatedAt); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan user"})
				return
			}
			users = append(users, user)
		}

		// Always return an array, even if empty
		if users == nil {
			users = []User{}
		}

		c.JSON(http.StatusOK, users)
	}
}

// Get user by ID (admin only)
func getUserHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		var user User
		err = db.QueryRow(`
			SELECT id, username, email, role, created_at
			FROM users
			WHERE id = ?
		`, id).Scan(&user.ID, &user.Username, &user.Email, &user.Role, &user.CreatedAt)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		c.JSON(http.StatusOK, user)
	}
}

// Create new user (admin only)
func createUserHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req struct {
			Username string `json:"username" binding:"required"`
			Email    string `json:"email"`
			Password string `json:"password" binding:"required,min=6"`
			Role     string `json:"role" binding:"required"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Check if username already exists
		var existingID int
		err := db.QueryRow("SELECT id FROM users WHERE username = ?", req.Username).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Username already exists"})
			return
		}

		// Check if email already exists (only if email is provided)
		if req.Email != "" {
			err = db.QueryRow("SELECT id FROM users WHERE email = ?", req.Email).Scan(&existingID)
			if err == nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Email already exists"})
				return
			}
		}

		// Hash password
		hashedPassword, err := hashPassword(req.Password)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password"})
			return
		}

		// Validate role
		if req.Role != "user" && req.Role != "admin" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid role. Must be 'user' or 'admin'"})
			return
		}

		result, err := db.Exec(`
			INSERT INTO users (username, email, password_hash, role)
			VALUES (?, ?, ?, ?)
		`, req.Username, req.Email, hashedPassword, req.Role)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create user"})
			return
		}

		id, _ := result.LastInsertId()

		var user User
		err = db.QueryRow(`
			SELECT id, username, email, role, created_at
			FROM users
			WHERE id = ?
		`, id).Scan(&user.ID, &user.Username, &user.Email, &user.Role, &user.CreatedAt)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve created user"})
			return
		}

		c.JSON(http.StatusCreated, user)
	}
}

// Update user (admin only)
func updateUserHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		var req struct {
			Username string `json:"username" binding:"required"`
			Email    string `json:"email"`
			Role     string `json:"role" binding:"required"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Validate role
		if req.Role != "user" && req.Role != "admin" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid role. Must be 'user' or 'admin'"})
			return
		}

		// Check if user exists
		var existingID int
		err = db.QueryRow("SELECT id FROM users WHERE id = ?", id).Scan(&existingID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Check if username already exists (excluding current user)
		err = db.QueryRow("SELECT id FROM users WHERE username = ? AND id != ?", req.Username, id).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Username already exists"})
			return
		}

		// Check if email already exists (excluding current user, only if email is provided)
		if req.Email != "" {
			err = db.QueryRow("SELECT id FROM users WHERE email = ? AND id != ?", req.Email, id).Scan(&existingID)
			if err == nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Email already exists"})
				return
			}
		}

		_, err = db.Exec(`
			UPDATE users 
			SET username = ?, email = ?, role = ?
			WHERE id = ?
		`, req.Username, req.Email, req.Role, id)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update user"})
			return
		}

		var user User
		err = db.QueryRow(`
			SELECT id, username, email, role, created_at
			FROM users
			WHERE id = ?
		`, id).Scan(&user.ID, &user.Username, &user.Email, &user.Role, &user.CreatedAt)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve updated user"})
			return
		}

		c.JSON(http.StatusOK, user)
	}
}

// Delete user (admin only)
func deleteUserHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		// Check if user exists
		var existingID int
		err = db.QueryRow("SELECT id FROM users WHERE id = ?", id).Scan(&existingID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Delete user's estimation lists and items first (cascade)
		_, err = db.Exec("DELETE FROM estimation_items WHERE list_id IN (SELECT id FROM estimation_lists WHERE user_id = ?)", id)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete user's estimation items"})
			return
		}

		_, err = db.Exec("DELETE FROM estimation_lists WHERE user_id = ?", id)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete user's estimation lists"})
			return
		}

		_, err = db.Exec("DELETE FROM users WHERE id = ?", id)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete user"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "User deleted successfully"})
	}
}