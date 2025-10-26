package main

import (
	"log"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
)

func main() {
	r := gin.Default()

	// Get current working directory
	wd, err := os.Getwd()
	if err != nil {
		log.Fatal("Failed to get working directory:", err)
	}

	// Serve static files with absolute paths
	staticDir := filepath.Join(wd, "static", "assets")
	r.Static("/assets", staticDir)
	
	// Serve index.html for root and SPA routes
	indexPath := filepath.Join(wd, "static", "index.html")
	r.GET("/", func(c *gin.Context) {
		c.File(indexPath)
	})
	
	// Serve index.html for all other routes (SPA)
	r.NoRoute(func(c *gin.Context) {
		c.File(indexPath)
	})

	// Initialize database
	db, err := InitDB()
	if err != nil {
		log.Fatal("Failed to initialize database:", err)
	}
	defer db.Close()

	// Setup API routes
	setupRoutes(r, db)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8888"
	}

	log.Printf("Server starting on port %s", port)
	log.Fatal(r.Run(":" + port))
}