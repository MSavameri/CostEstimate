package main

import (
	"bytes"
	"database/sql"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"os"
	"sort"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
	"gonum.org/v1/gonum/floats"
)

// GoVectorService handles pure Go vector operations
type GoVectorService struct {
	db         *sql.DB
	ollamaURL  string
	model      string
	mutex      sync.RWMutex
	vectors    map[int][]float64 // In-memory vector index
	metadata   map[int]string    // Product name metadata
	isIndexed  bool
	dimension  int
}

// BatchEmbeddingRequest represents batch embedding request
type BatchEmbeddingRequest struct {
	Texts []string `json:"texts"`
	Model string   `json:"model"`
}

// BatchEmbeddingResponse represents batch embedding response
type BatchEmbeddingResponse struct {
	Embeddings [][]float64 `json:"embeddings"`
	Model      string      `json:"model"`
	Dim        int         `json:"dimension"`
}

// NewGoVectorService creates a new Go vector service
func NewGoVectorService(db *sql.DB) *GoVectorService {
	ollamaURL := os.Getenv("OLLAMA_URL")
	if ollamaURL == "" {
		ollamaURL = "http://localhost:11434"
	}
	
	model := os.Getenv("OLLAMA_MODEL")
	if model == "" {
		model = "" // No default model - must be selected from web interface
	}

	return &GoVectorService{
		db:        db,
		ollamaURL: ollamaURL,
		model:     model,
		vectors:   make(map[int][]float64),
		metadata:  make(map[int]string),
		isIndexed: false,
		dimension: 0, // Will be set after first embedding
	}
}

// GenerateEmbedding generates embedding for a given text using Ollama
func (gvs *GoVectorService) GenerateEmbedding(text string) ([]float64, error) {
	request := map[string]interface{}{
		"model":  gvs.model,
		"prompt": text,
	}

	reqBody, err := json.Marshal(request)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal request: %v", err)
	}

	resp, err := http.Post(
		gvs.ollamaURL+"/api/embeddings",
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

	var ollamaResp map[string]interface{}
	if err := json.NewDecoder(resp.Body).Decode(&ollamaResp); err != nil {
		return nil, fmt.Errorf("failed to decode response: %v", err)
	}

	embedding, ok := ollamaResp["embedding"].([]interface{})
	if !ok {
		return nil, fmt.Errorf("invalid embedding response format")
	}

	vector := make([]float64, len(embedding))
	for i, val := range embedding {
		vector[i], ok = val.(float64)
		if !ok {
			return nil, fmt.Errorf("invalid embedding value type at index %d", i)
		}
	}

	// Set dimension if not set yet
	if gvs.dimension == 0 {
		gvs.dimension = len(vector)
		log.Printf("Set vector dimension to %d", gvs.dimension)
	}

	return vector, nil
}

// GenerateEmbeddingsBatch generates embeddings for multiple texts in batch
func (gvs *GoVectorService) GenerateEmbeddingsBatch(texts []string, batchSize int) ([][]float64, error) {
	if batchSize <= 0 {
		batchSize = 10 // Default batch size
	}

	log.Printf("Generating embeddings for %d texts with batch size %d", len(texts), batchSize)

	allEmbeddings := make([][]float64, 0, len(texts))

	for i := 0; i < len(texts); i += batchSize {
		end := i + batchSize
		if end > len(texts) {
			end = len(texts)
		}

		batch := texts[i:end]
		log.Printf("Processing batch %d/%d (texts %d-%d)", (i/batchSize)+1, (len(texts)+batchSize-1)/batchSize, i+1, end)

		batchEmbeddings := make([][]float64, len(batch))
		
		// Generate embeddings for this batch concurrently
		var wg sync.WaitGroup
		var mu sync.Mutex
		errors := make([]error, len(batch))

		for j, text := range batch {
			wg.Add(1)
			go func(idx int, txt string) {
				defer wg.Done()
				
				embedding, err := gvs.GenerateEmbedding(txt)
				if err != nil {
					errors[idx] = err
					return
				}
				
				mu.Lock()
				batchEmbeddings[idx] = embedding
				mu.Unlock()
			}(j, text)
		}
		
		wg.Wait()

		// Check for errors
		for j, err := range errors {
			if err != nil {
				log.Printf("Warning: failed to generate embedding for text %d: %v", i+j, err)
				// Skip this text but continue with others
				batchEmbeddings[j] = nil
			}
		}

		allEmbeddings = append(allEmbeddings, batchEmbeddings...)

		// Small delay to avoid overwhelming Ollama
		time.Sleep(100 * time.Millisecond)
	}

	return allEmbeddings, nil
}

// AddVector adds a vector to the index
func (gvs *GoVectorService) AddVector(id int, text string, vector []float64) {
	gvs.mutex.Lock()
	defer gvs.mutex.Unlock()

	gvs.vectors[id] = vector
	gvs.metadata[id] = text
	gvs.isIndexed = true
}

// CalculateCosineSimilarity calculates cosine similarity between two vectors
func (gvs *GoVectorService) CalculateCosineSimilarity(a, b []float64) float64 {
	if len(a) != len(b) {
		return 0
	}

	// Use gonum for efficient calculation
	return floats.Dot(a, b) / (math.Sqrt(floats.Dot(a, a)) * math.Sqrt(floats.Dot(b, b)))
}

// SearchSimilar performs similarity search in the vector index
func (gvs *GoVectorService) SearchSimilar(query string, topK int, threshold float64) ([]RAGSearchResult, error) {
	// Generate embedding for query
	queryVector, err := gvs.GenerateEmbedding(query)
	if err != nil {
		return nil, fmt.Errorf("failed to generate query embedding: %v", err)
	}

	gvs.mutex.RLock()
	defer gvs.mutex.RUnlock()

	if !gvs.isIndexed || len(gvs.vectors) == 0 {
		return nil, fmt.Errorf("no vectors indexed")
	}

	// Calculate similarities
	type similarityResult struct {
		productCode int
		productName string
		score       float64
	}

	var similarities []similarityResult
	for id, vector := range gvs.vectors {
		score := gvs.CalculateCosineSimilarity(queryVector, vector)
		if score >= threshold {
			similarities = append(similarities, similarityResult{
				productCode: id,
				productName: gvs.metadata[id],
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
		err := gvs.db.QueryRow("SELECT id, product_id, product_code, product_name FROM parts WHERE product_code = ?", 
			sim.productCode).Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		if err != nil {
			if err == sql.ErrNoRows {
				// Part not found in database, use cached metadata but log warning
				fmt.Printf("Warning: Product code %d not found in parts database, using cached name '%s'\n", sim.productCode, sim.productName)
				results = append(results, RAGSearchResult{
					ProductCode: sim.productCode,
					ProductName: sim.productName,
					Score:       sim.score,
					Part: Part{
						ID:          0,
						ProductID:   0,
						ProductCode:  sim.productCode,
						ProductName:  sim.productName,
					},
				})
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

// CreateIndex creates vector index from all parts in database
func (gvs *GoVectorService) CreateIndex() error {
	query := "SELECT id, product_id, product_code, product_name FROM parts WHERE product_name IS NOT NULL AND product_name != '' ORDER BY product_code"
	rows, err := gvs.db.Query(query)
	if err != nil {
		return fmt.Errorf("failed to query parts: %v", err)
	}
	defer rows.Close()

	var parts []struct {
		ID          int
		ProductID   int
		ProductCode int
		ProductName string
	}

	for rows.Next() {
		var part struct {
			ID          int
			ProductID   int
			ProductCode int
			ProductName string
		}
		err := rows.Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		if err != nil {
			return fmt.Errorf("failed to scan part: %v", err)
		}
		parts = append(parts, part)
	}

	if len(parts) == 0 {
		return fmt.Errorf("no parts found to index")
	}

	log.Printf("Creating vector index for %d parts using model %s...", len(parts), gvs.model)

	// Extract texts for batch processing
	texts := make([]string, len(parts))
	for i, part := range parts {
		texts[i] = part.ProductName
	}

	// Generate embeddings in batches
	batchSize := 50 // Optimal batch size for performance
	embeddings, err := gvs.GenerateEmbeddingsBatch(texts, batchSize)
	if err != nil {
		return fmt.Errorf("failed to generate batch embeddings: %v", err)
	}

	// Clear existing index
	gvs.mutex.Lock()
	gvs.vectors = make(map[int][]float64)
	gvs.metadata = make(map[int]string)
	gvs.mutex.Unlock()

	// Add vectors to index
	successCount := 0
	for i, embedding := range embeddings {
		if embedding != nil && len(embedding) > 0 {
			gvs.AddVector(parts[i].ProductCode, parts[i].ProductName, embedding)
			successCount++
		}
	}

	gvs.mutex.RLock()
	finalCount := len(gvs.vectors)
	gvs.mutex.RUnlock()

	log.Printf("Vector index created successfully: %d/%d parts indexed (%.1f%%)", 
		successCount, len(parts), float64(successCount)/float64(len(parts))*100)

	if finalCount == 0 {
		return fmt.Errorf("failed to create any embeddings")
	}

	return nil
}

// GetIndexStats returns statistics about the vector index
func (gvs *GoVectorService) GetIndexStats() (map[string]interface{}, error) {
	var totalParts int
	err := gvs.db.QueryRow("SELECT COUNT(*) FROM parts WHERE product_name IS NOT NULL AND product_name != ''").Scan(&totalParts)
	if err != nil {
		return nil, fmt.Errorf("failed to count parts: %v", err)
	}

	gvs.mutex.RLock()
	indexedCount := len(gvs.vectors)
	isIndexed := gvs.isIndexed
	dimension := gvs.dimension
	gvs.mutex.RUnlock()

	stats := map[string]interface{}{
		"total_parts":       totalParts,
		"indexed_count":     indexedCount,
		"is_indexed":        isIndexed,
		"dimension":         dimension,
		"model":             gvs.model,
		"ollama_url":        gvs.ollamaURL,
		"coverage_percentage": float64(indexedCount) / float64(totalParts) * 100,
		"use_go_vectors":    true,
		"memory_usage_mb":   float64(indexedCount*dimension*8) / 1024 / 1024, // Rough estimate
	}

	return stats, nil
}

// ClearIndex clears the vector index
func (gvs *GoVectorService) ClearIndex() error {
	gvs.mutex.Lock()
	defer gvs.mutex.Unlock()

	gvs.vectors = make(map[int][]float64)
	gvs.metadata = make(map[int]string)
	gvs.isIndexed = false
	gvs.dimension = 0

	log.Println("Vector index cleared")
	return nil
}

// SaveIndex saves the vector index to binary file (similar to Faiss format)
func (gvs *GoVectorService) SaveIndex(filename string) error {
	gvs.mutex.RLock()
	defer gvs.mutex.RUnlock()

	if !gvs.isIndexed {
		return fmt.Errorf("no index to save")
	}

	// Create binary file format similar to Faiss
	// Format: [header][metadata][vectors_data][metadata_data]
	
	file, err := os.Create(filename)
	if err != nil {
		return fmt.Errorf("failed to create index file: %v", err)
	}
	defer file.Close()

	// Write header
	header := struct {
		Magic      [8]byte // "GOVECTOR"
		Version    uint32   // Version 1
		Dimension  uint32   // Vector dimension
		Count      uint32   // Number of vectors
		Reserved   [4]byte // Reserved for future use
	}{
		Magic:     [8]byte{'G', 'O', 'V', 'E', 'C', 'T', 'O', 'R'},
		Version:   1,
		Dimension: uint32(gvs.dimension),
		Count:     uint32(len(gvs.vectors)),
		Reserved:  [4]byte{0, 0, 0, 0},
	}

	if err := binary.Write(file, binary.LittleEndian, &header); err != nil {
		return fmt.Errorf("failed to write header: %v", err)
	}

	// Write vector data
	for id, vector := range gvs.vectors {
		// Write ID
		if err := binary.Write(file, binary.LittleEndian, uint32(id)); err != nil {
			return fmt.Errorf("failed to write vector ID: %v", err)
		}

		// Write vector
		for _, val := range vector {
			if err := binary.Write(file, binary.LittleEndian, float32(val)); err != nil {
				return fmt.Errorf("failed to write vector value: %v", err)
			}
		}
	}

	// Write metadata as JSON at the end
	metadata := map[string]interface{}{
		"model":       gvs.model,
		"dimension":   gvs.dimension,
		"count":       len(gvs.vectors),
		"created_at":  time.Now(),
		"product_names": gvs.metadata,
	}

	metadataJSON, err := json.Marshal(metadata)
	if err != nil {
		return fmt.Errorf("failed to marshal metadata: %v", err)
	}

	// Write metadata length
	if err := binary.Write(file, binary.LittleEndian, uint32(len(metadataJSON))); err != nil {
		return fmt.Errorf("failed to write metadata length: %v", err)
	}

	// Write metadata
	if _, err := file.Write(metadataJSON); err != nil {
		return fmt.Errorf("failed to write metadata: %v", err)
	}

	log.Printf("Vector index saved to %s (%d vectors, dim=%d)", filename, len(gvs.vectors), gvs.dimension)
	return nil
}

// LoadIndex loads the vector index from binary file (similar to Faiss format)
func (gvs *GoVectorService) LoadIndex(filename string) error {
	file, err := os.Open(filename)
	if err != nil {
		return fmt.Errorf("failed to open index file: %v", err)
	}
	defer file.Close()

	// Read and verify header
	var header struct {
		Magic    [8]byte
		Version  uint32
		Dimension uint32
		Count    uint32
		Reserved [4]byte
	}

	if err := binary.Read(file, binary.LittleEndian, &header); err != nil {
		return fmt.Errorf("failed to read header: %v", err)
	}

	// Verify magic bytes
	magicStr := string(header.Magic[:])
	if magicStr != "GOVECTOR" {
		return fmt.Errorf("invalid index format: expected 'GOVECTOR', got '%s'", magicStr)
	}

	// Verify version
	if header.Version != 1 {
		return fmt.Errorf("unsupported index version: %d", header.Version)
	}

	gvs.mutex.Lock()
	defer gvs.mutex.Unlock()

	// Clear existing data
	gvs.vectors = make(map[int][]float64)
	gvs.metadata = make(map[int]string)
	gvs.dimension = int(header.Dimension)

	// Read vector data
	for i := 0; i < int(header.Count); i++ {
		var id uint32
		if err := binary.Read(file, binary.LittleEndian, &id); err != nil {
			return fmt.Errorf("failed to read vector ID %d: %v", i, err)
		}

		// Read vector
		vector := make([]float64, gvs.dimension)
		for j := 0; j < gvs.dimension; j++ {
			var val float32
			if err := binary.Read(file, binary.LittleEndian, &val); err != nil {
				return fmt.Errorf("failed to read vector value %d,%d: %v", i, j, err)
			}
			vector[j] = float64(val)
		}

		gvs.vectors[int(id)] = vector
	}

	// Read metadata length
	var metadataLen uint32
	if err := binary.Read(file, binary.LittleEndian, &metadataLen); err != nil {
		return fmt.Errorf("failed to read metadata length: %v", err)
	}

	// Read metadata
	metadataJSON := make([]byte, metadataLen)
	if _, err := file.Read(metadataJSON); err != nil {
		return fmt.Errorf("failed to read metadata: %v", err)
	}

	// Parse metadata
	var metadata map[string]interface{}
	if err := json.Unmarshal(metadataJSON, &metadata); err != nil {
		return fmt.Errorf("failed to parse metadata: %v", err)
	}

	// Extract model and product names
	if model, ok := metadata["model"].(string); ok {
		gvs.model = model
	}

	if productNames, ok := metadata["product_names"].(map[string]interface{}); ok {
		for idStr, name := range productNames {
			if id, err := strconv.Atoi(idStr); err == nil {
				if nameStr, ok := name.(string); ok {
					gvs.metadata[id] = nameStr
				}
			}
		}
	}

	gvs.isIndexed = true

	log.Printf("Vector index loaded from %s (%d vectors, dim=%d)", filename, len(gvs.vectors), gvs.dimension)
	return nil
}

// Global Go vector service instance
var goVectorService *GoVectorService

// InitializeGoVectorService initializes the global Go vector service
func InitializeGoVectorService(db *sql.DB) error {
	goVectorService = NewGoVectorService(db)
	
	// Try to load existing index (binary format)
	if _, err := os.Stat("go_vector_index.bin"); err == nil {
		err := goVectorService.LoadIndex("go_vector_index.bin")
		if err != nil {
			log.Printf("Warning: failed to load existing vector index: %v", err)
		} else {
			log.Println("Loaded existing vector index from binary file")
		}
	}

	return nil
}

// RAG search handler using Go vectors
func ragSearchGoHandler(c *gin.Context) {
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

	startTime := time.Now()

	results, err := goVectorService.SearchSimilar(req.Query, req.TopK, req.Threshold)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	took := time.Since(startTime)

	response := RAGSearchResponse{
		Query:   req.Query,
		Results: results,
		Total:   len(results),
		Model:   "GoVectors-" + goVectorService.model,
		Took:    took.String(),
	}

	c.JSON(http.StatusOK, response)
}

// Create Go vectors embeddings handler
func createGoVectorsHandler(c *gin.Context) {
	var req CreateEmbeddingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate that model is provided (no default allowed)
	if req.Model == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Model selection is required. Please select a model from the dropdown.",
			"message": "No default model configured - you must select a model from the web interface.",
		})
		return
	}

	// Update service configuration temporarily
	if req.OllamaURL != "" {
		goVectorService.ollamaURL = req.OllamaURL
	}
	if req.Model != "" {
		goVectorService.model = req.Model
	}

	log.Printf("Creating embeddings with model: %s, URL: %s", goVectorService.model, goVectorService.ollamaURL)

	err := goVectorService.CreateIndex()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Save index to binary file
	err = goVectorService.SaveIndex("go_vector_index.bin")
	if err != nil {
		log.Printf("Warning: failed to save index to binary file: %v", err)
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      "Go vector embeddings created successfully",
		"model":        goVectorService.model,
		"ollama_url":    goVectorService.ollamaURL,
		"use_go_vectors": true,
		"dimension":    goVectorService.dimension,
	})
}

// Get Go vectors stats handler
func goVectorsStatsHandler(c *gin.Context) {
	stats, err := goVectorService.GetIndexStats()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, stats)
}

// Delete Go vectors embeddings handler
func deleteGoVectorsHandler(c *gin.Context) {
	err := goVectorService.ClearIndex()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Remove index file
	if _, err := os.Stat("go_vector_index.bin"); err == nil {
		os.Remove("go_vector_index.bin")
	}

	c.JSON(http.StatusOK, gin.H{"message": "Go vector embeddings deleted successfully"})
}

// Go vectors diagnostic handler
func goVectorsDiagnosticHandler(c *gin.Context) {
	if goVectorService == nil || !goVectorService.isIndexed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Go vectors service not initialized"})
		return
	}

	type MissingPartInfo struct {
		ProductCode int    `json:"product_code"`
		CachedName  string `json:"cached_name"`
	}

	type PartInfo struct {
		ProductCode int    `json:"product_code"`
		ProductName string `json:"product_name"`
		InDatabase  bool   `json:"in_database"`
	}

	type DiagnosticInfo struct {
		VectorCount     int                    `json:"vector_count"`
		Model           string                 `json:"model"`
		MissingParts    []MissingPartInfo      `json:"missing_parts"`
		SampleParts     []PartInfo             `json:"sample_parts"`
		DatabaseParts   int                    `json:"database_parts"`
	}

	diagnostic := DiagnosticInfo{
		VectorCount: len(goVectorService.vectors),
		Model:       goVectorService.model,
		MissingParts: []MissingPartInfo{},
		SampleParts:  []PartInfo{},
	}

	// Check database parts count
	err := goVectorService.db.QueryRow("SELECT COUNT(*) FROM parts WHERE product_name IS NOT NULL AND product_name != ''").Scan(&diagnostic.DatabaseParts)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to count database parts"})
		return
	}

	// Check for missing parts in database
	missingCount := 0
	sampleCount := 0
	for productCode, productName := range goVectorService.metadata {
		var dbProductName string
		err := goVectorService.db.QueryRow("SELECT product_name FROM parts WHERE product_code = ?", productCode).Scan(&dbProductName)
		
		partInfo := PartInfo{
			ProductCode: productCode,
			ProductName: productName,
			InDatabase:  err != sql.ErrNoRows,
		}

		// Add to sample parts (first 10)
		if sampleCount < 10 {
			diagnostic.SampleParts = append(diagnostic.SampleParts, partInfo)
			sampleCount++
		}

		// Track missing parts
		if err == sql.ErrNoRows {
			missingCount++
			if len(diagnostic.MissingParts) < 20 { // Limit to first 20 missing parts
				diagnostic.MissingParts = append(diagnostic.MissingParts, MissingPartInfo{
					ProductCode: productCode,
					CachedName:  productName,
				})
			}
		}
	}

	c.JSON(http.StatusOK, diagnostic)
}