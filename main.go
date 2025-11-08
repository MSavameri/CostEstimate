package main

import (
	"log"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
	"github.com/gin-contrib/cors"
)

func main() {
	r := gin.Default()

	// CORS middleware
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://costestimation.datall.ir:8888", "https://costestimation.datall.ir"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization", "Accept"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge: 12 * 60 * 60, // 12 hours
	}))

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

	// Initialize embedding service
	err = InitializeEmbeddingService(db)
	if err != nil {
		log.Printf("Warning: Failed to initialize embedding service: %v", err)
	} else {
		log.Println("Embedding service initialized successfully")
	}

	// Initialize Go vectors service
	err = InitializeGoVectorService(db)
	if err != nil {
		log.Printf("Warning: Failed to initialize Go vectors service: %v", err)
	} else {
		log.Println("Go vectors service initialized successfully")
	}

	// Setup API routes
	setupRoutes(r, db)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8888"
	}

	log.Printf("Server starting on port %s", port)
	log.Fatal(r.Run(":" + port))
}