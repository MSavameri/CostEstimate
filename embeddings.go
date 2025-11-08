package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

// EmbeddingVector represents a vector embedding
type EmbeddingVector struct {
	ID          int       `json:"id"`
	ProductCode int       `json:"product_code"`
	ProductName string    `json:"product_name"`
	Vector      []float64 `json:"vector"`
	CreatedAt   time.Time `json:"created_at"`
}

// RAGSearchRequest represents a RAG search request
type RAGSearchRequest struct {
	Query       string  `json:"query" binding:"required"`
	TopK        int     `json:"top_k"`
	Threshold   float64 `json:"threshold"`
	Model       string  `json:"model"`
}

// RAGSearchResult represents a single search result
type RAGSearchResult struct {
	ProductCode int     `json:"product_code"`
	ProductName string  `json:"product_name"`
	Score       float64 `json:"score"`
	Part        Part    `json:"part"`
}

// RAGSearchResponse represents the response for RAG search
type RAGSearchResponse struct {
	Query      string           `json:"query"`
	Results    []RAGSearchResult `json:"results"`
	Total      int              `json:"total"`
	Model      string           `json:"model"`
	Took       string           `json:"took"`
}

// OllamaEmbedRequest represents request to Ollama embeddings API
type OllamaEmbedRequest struct {
	Model  string `json:"model"`
	Prompt string `json:"prompt"`
}

// OllamaEmbedResponse represents response from Ollama embeddings API
type OllamaEmbedResponse struct {
	Embedding []float64 `json:"embedding"`
}

// OllamaModel represents an Ollama model
type OllamaModel struct {
	Name       string `json:"name"`
	Size       int64  `json:"size"`
	Digest     string `json:"digest"`
	ModifiedAt string `json:"modified_at"`
}

// OllamaModelsResponse represents response from Ollama models API
type OllamaModelsResponse struct {
	Models []OllamaModel `json:"models"`
}

// CreateEmbeddingsRequest represents request to create embeddings
type CreateEmbeddingsRequest struct {
	Model     string `json:"model"`
	OllamaURL string `json:"ollama_url"`
}

// PullModelRequest represents request to pull a model
type PullModelRequest struct {
	Model string `json:"model"`
}

// TestConnectionRequest represents request to test Ollama connection
type TestConnectionRequest struct {
	URL string `json:"url"`
}

// EmbeddingService handles embedding operations
type EmbeddingService struct {
	db       *sql.DB
	ollamaURL string
	model    string
	mutex    sync.RWMutex
	vectors  map[int][]float64 // In-memory cache for vectors
}

// NewEmbeddingService creates a new embedding service
func NewEmbeddingService(db *sql.DB) *EmbeddingService {
	ollamaURL := os.Getenv("OLLAMA_URL")
	if ollamaURL == "" {
		ollamaURL = "http://localhost:11434"
	}
	
	model := os.Getenv("OLLAMA_MODEL")
	if model == "" {
		model = "" // No default model - must be selected from web interface
	}

	return &EmbeddingService{
		db:        db,
		ollamaURL: ollamaURL,
		model:     model,
		vectors:   make(map[int][]float64),
	}
}

// InitializeEmbeddingTable creates the embeddings table if it doesn't exist
func (es *EmbeddingService) InitializeEmbeddingTable() error {
	query := `
	CREATE TABLE IF NOT EXISTS embeddings (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		product_code INTEGER NOT NULL,
		product_name TEXT NOT NULL,
		vector BLOB NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(product_code)
	);`
	
	_, err := es.db.Exec(query)
	if err != nil {
		return fmt.Errorf("failed to create embeddings table: %v", err)
	}

	// Create index for faster search
	_, err = es.db.Exec("CREATE INDEX IF NOT EXISTS idx_embeddings_product_code ON embeddings(product_code)")
	if err != nil {
		return fmt.Errorf("failed to create index: %v", err)
	}

	return nil
}

// GenerateEmbedding generates embedding for a given text using Ollama
func (es *EmbeddingService) GenerateEmbedding(text string) ([]float64, error) {
	request := OllamaEmbedRequest{
		Model:  es.model,
		Prompt: text,
	}

	reqBody, err := json.Marshal(request)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal request: %v", err)
	}

	resp, err := http.Post(
		es.ollamaURL+"/api/embeddings",
		"application/json",
		bytes.NewBuffer(reqBody),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to call Ollama API: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("Ollama API returned status %d: %s", resp.StatusCode, string(body))
	}

	var ollamaResp OllamaEmbedResponse
	if err := json.NewDecoder(resp.Body).Decode(&ollamaResp); err != nil {
		return nil, fmt.Errorf("failed to decode response: %v", err)
	}

	return ollamaResp.Embedding, nil
}

// StoreEmbedding stores an embedding in the database
func (es *EmbeddingService) StoreEmbedding(productCode int, productName string, vector []float64) error {
	// Serialize vector to JSON
	vectorJSON, err := json.Marshal(vector)
	if err != nil {
		return fmt.Errorf("failed to marshal vector: %v", err)
	}

	query := `
	INSERT OR REPLACE INTO embeddings (product_code, product_name, vector, created_at)
	VALUES (?, ?, ?, CURRENT_TIMESTAMP)`

	_, err = es.db.Exec(query, productCode, productName, vectorJSON)
	if err != nil {
		return fmt.Errorf("failed to store embedding: %v", err)
	}

	// Update in-memory cache
	es.mutex.Lock()
	es.vectors[productCode] = vector
	es.mutex.Unlock()

	return nil
}

// LoadEmbeddings loads all embeddings from database into memory
func (es *EmbeddingService) LoadEmbeddings() error {
	query := "SELECT product_code, vector FROM embeddings"
	rows, err := es.db.Query(query)
	if err != nil {
		return fmt.Errorf("failed to query embeddings: %v", err)
	}
	defer rows.Close()

	es.mutex.Lock()
	defer es.mutex.Unlock()

	es.vectors = make(map[int][]float64)

	for rows.Next() {
		var productCode int
		var vectorJSON string
		
		err := rows.Scan(&productCode, &vectorJSON)
		if err != nil {
			return fmt.Errorf("failed to scan row: %v", err)
		}

		var vector []float64
		if err := json.Unmarshal([]byte(vectorJSON), &vector); err != nil {
			return fmt.Errorf("failed to unmarshal vector: %v", err)
		}

		es.vectors[productCode] = vector
	}

	return nil
}

// CalculateCosineSimilarity calculates cosine similarity between two vectors
func (es *EmbeddingService) CalculateCosineSimilarity(a, b []float64) float64 {
	if len(a) != len(b) {
		return 0
	}

	var dotProduct, normA, normB float64
	for i := 0; i < len(a); i++ {
		dotProduct += a[i] * b[i]
		normA += a[i] * a[i]
		normB += b[i] * b[i]
	}

	if normA == 0 || normB == 0 {
		return 0
	}

	return dotProduct / (math.Sqrt(normA) * math.Sqrt(normB))
}

// SearchSimilar performs similarity search
func (es *EmbeddingService) SearchSimilar(query string, topK int, threshold float64) ([]RAGSearchResult, error) {
	// Generate embedding for query
	queryVector, err := es.GenerateEmbedding(query)
	if err != nil {
		return nil, fmt.Errorf("failed to generate query embedding: %v", err)
	}

	es.mutex.RLock()
	defer es.mutex.RUnlock()

	// Calculate similarities
	type similarityResult struct {
		productCode int
		productName string
		score       float64
	}

	var similarities []similarityResult
	for productCode, vector := range es.vectors {
		score := es.CalculateCosineSimilarity(queryVector, vector)
		if score >= threshold {
			similarities = append(similarities, similarityResult{
				productCode: productCode,
				productName: "", // We'll fetch this from database
				score:       score,
			})
		}
	}

	// Sort by score (descending)
	sort.Slice(similarities, func(i, j int) bool {
		return similarities[i].score > similarities[j].score
	})

	// Limit results
	if topK > 0 && len(similarities) > topK {
		similarities = similarities[:topK]
	}

	// Fetch product details and convert to response format
	var results []RAGSearchResult
	for _, sim := range similarities {
		var part Part
		err := es.db.QueryRow("SELECT id, product_id, product_code, product_name FROM parts WHERE product_code = ?", 
			sim.productCode).Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		if err != nil {
			if err == sql.ErrNoRows {
				// Part not found, skip
				continue
			}
			return nil, fmt.Errorf("failed to fetch part details: %v", err)
		}

		results = append(results, RAGSearchResult{
			ProductCode: sim.productCode,
			ProductName: part.ProductName,
			Score:       sim.score,
			Part:        part,
		})
	}

	return results, nil
}

// CreateEmbeddingsForAllParts generates embeddings for all parts in the database
func (es *EmbeddingService) CreateEmbeddingsForAllParts() error {
	query := "SELECT id, product_id, product_code, product_name FROM parts ORDER BY product_code"
	rows, err := es.db.Query(query)
	if err != nil {
		return fmt.Errorf("failed to query parts: %v", err)
	}
	defer rows.Close()

	var parts []Part
	for rows.Next() {
		var part Part
		err := rows.Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		if err != nil {
			return fmt.Errorf("failed to scan part: %v", err)
		}
		parts = append(parts, part)
	}

	log.Printf("Generating embeddings for %d parts using model %s...", len(parts), es.model)

	for i, part := range parts {
		if i%10 == 0 {
			log.Printf("Processing part %d/%d: %s", i+1, len(parts), part.ProductName)
		}

		// Check if embedding already exists
		var exists bool
		err := es.db.QueryRow("SELECT EXISTS(SELECT 1 FROM embeddings WHERE product_code = ?)", part.ProductCode).Scan(&exists)
		if err != nil {
			log.Printf("Warning: failed to check if embedding exists for part %d: %v", part.ProductCode, err)
			continue
		}

		if exists {
			log.Printf("Embedding already exists for part %d, skipping", part.ProductCode)
			continue
		}

		// Generate embedding
		vector, err := es.GenerateEmbedding(part.ProductName)
		if err != nil {
			log.Printf("Warning: failed to generate embedding for part %d: %v", part.ProductCode, err)
			continue
		}

		// Store embedding
		err = es.StoreEmbedding(part.ProductCode, part.ProductName, vector)
		if err != nil {
			log.Printf("Warning: failed to store embedding for part %d: %v", part.ProductCode, err)
			continue
		}
	}

	log.Printf("Embedding generation completed. Loading embeddings into memory...")
	
	// Reload embeddings into memory
	err = es.LoadEmbeddings()
	if err != nil {
		return fmt.Errorf("failed to reload embeddings: %v", err)
	}

	log.Printf("Loaded %d embeddings into memory", len(es.vectors))

	return nil
}

// GetEmbeddingStats returns statistics about embeddings
func (es *EmbeddingService) GetEmbeddingStats() (map[string]interface{}, error) {
	var totalParts, totalEmbeddings int

	// Count total parts
	err := es.db.QueryRow("SELECT COUNT(*) FROM parts").Scan(&totalParts)
	if err != nil {
		return nil, fmt.Errorf("failed to count parts: %v", err)
	}

	// Count total embeddings
	err = es.db.QueryRow("SELECT COUNT(*) FROM embeddings").Scan(&totalEmbeddings)
	if err != nil {
		return nil, fmt.Errorf("failed to count embeddings: %v", err)
	}

	es.mutex.RLock()
	memoryCount := len(es.vectors)
	es.mutex.RUnlock()

	stats := map[string]interface{}{
		"total_parts":        totalParts,
		"total_embeddings":   totalEmbeddings,
		"memory_cached":      memoryCount,
		"ollama_model":       es.model,
		"ollama_url":         es.ollamaURL,
		"coverage_percentage": float64(totalEmbeddings) / float64(totalParts) * 100,
	}

	return stats, nil
}

// Global embedding service instance
var embeddingService *EmbeddingService

// InitializeEmbeddingService initializes the global embedding service
func InitializeEmbeddingService(db *sql.DB) error {
	embeddingService = NewEmbeddingService(db)
	
	err := embeddingService.InitializeEmbeddingTable()
	if err != nil {
		return fmt.Errorf("failed to initialize embedding table: %v", err)
	}

	// Load existing embeddings into memory
	err = embeddingService.LoadEmbeddings()
	if err != nil {
		log.Printf("Warning: failed to load existing embeddings: %v", err)
	}

	return nil
}

// RAG search handler
func ragSearchHandler(c *gin.Context) {
	var req RAGSearchRequest
	
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Set defaults
	if req.TopK <= 0 {
		req.TopK = 10
	}
	if req.Threshold <= 0 {
		req.Threshold = 0.5
	}
	if req.Model == "" {
		req.Model = embeddingService.model
	}

	startTime := time.Now()

	results, err := embeddingService.SearchSimilar(req.Query, req.TopK, req.Threshold)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	took := time.Since(startTime)

	response := RAGSearchResponse{
		Query:   req.Query,
		Results: results,
		Total:   len(results),
		Model:   req.Model,
		Took:    took.String(),
	}

	c.JSON(http.StatusOK, response)
}

// Create embeddings handler
func createEmbeddingsHandler(c *gin.Context) {
	err := embeddingService.CreateEmbeddingsForAllParts()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Embeddings created successfully"})
}

// Get embedding stats handler
func embeddingStatsHandler(c *gin.Context) {
	stats, err := embeddingService.GetEmbeddingStats()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, stats)
}

// Test Ollama connection handler
func testOllamaConnectionHandler(c *gin.Context) {
	// Read raw body for debugging
	body, err := c.GetRawData()
	if err != nil {
		log.Printf("Failed to read request body: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to read request body"})
		return
	}
	log.Printf("Raw request body: %s", string(body))

	var req TestConnectionRequest
	if err := json.Unmarshal(body, &req); err != nil {
		log.Printf("Failed to unmarshal JSON request: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Use provided URL or fallback to default
	url := req.URL
	if url == "" {
		url = embeddingService.ollamaURL
		if url == "" {
			url = "http://localhost:11434" // Final fallback
		}
	}

	log.Printf("Testing Ollama connection to: %s", url)
	log.Printf("Request body URL field: '%s', req.URL: '%s'", req.URL, url)

	// Test connection by listing models
	resp, err := http.Get(url + "/api/tags")
	if err != nil {
		log.Printf("Failed to connect to Ollama at %s: %v", url, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Failed to connect to Ollama at %s: %v", url, err)})
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Printf("Ollama API returned status %d", resp.StatusCode)
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Ollama API returned status %d", resp.StatusCode)})
		return
	}

	log.Printf("Successfully connected to Ollama at %s", url)
	c.JSON(http.StatusOK, gin.H{"status": "connected", "url": url})
}

// Get Ollama models handler
func getOllamaModelsHandler(c *gin.Context) {
	url := embeddingService.ollamaURL
	log.Printf("Fetching models from Ollama at: %s", url)
	
	// Log request info
	log.Printf("Request headers: %+v", c.Request.Header)
	
	resp, err := http.Get(url + "/api/tags")
	if err != nil {
		log.Printf("Failed to fetch models from Ollama: %v", err)
		// Check if it's a connection error
		if strings.Contains(err.Error(), "connection refused") {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Ollama service is not running. Please start Ollama with 'ollama serve' or 'sudo systemctl start ollama'"})
		} else if strings.Contains(err.Error(), "no such host") {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Cannot connect to Ollama. Please check the URL and ensure Ollama is running"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Failed to fetch models: %v", err)})
		}
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Printf("Ollama API returned status %d", resp.StatusCode)
		// Read response body for debugging
		body, _ := io.ReadAll(resp.Body)
		log.Printf("Ollama response body: %s", string(body))
		
		if resp.StatusCode == 404 {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Ollama API endpoint not found. Please ensure you have a compatible version of Ollama installed"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Ollama API returned status %d", resp.StatusCode)})
		}
		return
	}

	var modelsResp OllamaModelsResponse
	if err := json.NewDecoder(resp.Body).Decode(&modelsResp); err != nil {
		log.Printf("Failed to decode Ollama response: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to decode Ollama response"})
		return
	}

	log.Printf("Successfully fetched %d models from Ollama", len(modelsResp.Models))
	c.JSON(http.StatusOK, gin.H{"models": modelsResp.Models})
}

// Pull Ollama model handler
func pullOllamaModelHandler(c *gin.Context) {
	var req PullModelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// For now, we'll just return a message that the user should pull manually
	// In a production environment, you might want to implement streaming support
	c.JSON(http.StatusOK, gin.H{
		"message": fmt.Sprintf("Please run 'ollama pull %s' manually to download the model", req.Model),
	})
}

// Enhanced create embeddings handler
func createEmbeddingsEnhancedHandler(c *gin.Context) {
	var req CreateEmbeddingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Update service configuration temporarily
	if req.OllamaURL != "" {
		embeddingService.ollamaURL = req.OllamaURL
	}
	if req.Model != "" {
		embeddingService.model = req.Model
	}

	err := embeddingService.CreateEmbeddingsForAllParts()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Embeddings created successfully",
		"model":   embeddingService.model,
		"url":     embeddingService.ollamaURL,
	})
}

// Delete embeddings handler
func deleteEmbeddingsHandler(c *gin.Context) {
	_, err := embeddingService.db.Exec("DELETE FROM embeddings")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete embeddings"})
		return
	}

	// Clear memory cache
	embeddingService.mutex.Lock()
	embeddingService.vectors = make(map[int][]float64)
	embeddingService.mutex.Unlock()

	c.JSON(http.StatusOK, gin.H{"message": "Embeddings deleted successfully"})
}