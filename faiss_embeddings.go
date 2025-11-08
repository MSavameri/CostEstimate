package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io/ioutil"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

// FaissService handles Faiss-based vector operations
type FaissService struct {
	db           *sql.DB
	ollamaURL    string
	model        string
	indexPath    string
	pythonScript string
	mutex        sync.RWMutex
	isIndexed    bool
}

// NewFaissService creates a new Faiss service
func NewFaissService(db *sql.DB) *FaissService {
	// Create faiss directory if it doesn't exist
	faissDir := "faiss_data"
	os.MkdirAll(faissDir, 0755)

	// Create Python script for Faiss operations
	pythonScript := filepath.Join(faissDir, "faiss_manager.py")
	createFaissPythonScript(pythonScript)

	return &FaissService{
		db:           db,
		ollamaURL:    os.Getenv("OLLAMA_URL"),
		model:        os.Getenv("OLLAMA_MODEL"),
		indexPath:    filepath.Join(faissDir, "faiss_index.index"),
		pythonScript:  pythonScript,
		isIndexed:    false,
	}
}

// createFaissPythonScript creates a Python script for Faiss operations
func createFaissPythonScript(scriptPath string) {
	script := `import sys
import os
import json
import sqlite3
import faiss
import numpy as np
import time
from transformers import AutoTokenizer, AutoModel
import torch

def mean_pooling(model_output, attention_mask):
    token_embeddings = model_output[0]
    input_mask_expanded = attention_mask.unsqueeze(-1).expand(token_embeddings.size()).float()
    res = torch.sum(token_embeddings * input_mask_expanded, 1) / torch.clamp(input_mask_expanded.sum(1), min=1e-9)
    res = res / torch.norm(res, dim=1)[:, None]
    return res

def load_model(model_name="sentence-transformers/all-MiniLM-L6-v2"):
    """Load embedding model"""
    print(f"Loading model: {model_name}")
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    model = AutoModel.from_pretrained(model_name)
    return tokenizer, model

def generate_embedding(text, tokenizer, model):
    """Generate embedding for a single text"""
    encoded_input = tokenizer(text, padding=True, truncation=True, return_tensors='pt')
    with torch.no_grad():
        model_output = model(**encoded_input)
        embedding = mean_pooling(model_output, encoded_input['attention_mask'])
    return embedding.squeeze().numpy()

def generate_embeddings_batch(texts, tokenizer, model, batch_size=32):
    """Generate embeddings for batch of texts"""
    all_embeddings = []
    for i in range(0, len(texts), batch_size):
        batch = texts[i:i + batch_size]
        encoded_input = tokenizer(batch, padding=True, truncation=True, return_tensors='pt')
        with torch.no_grad():
            model_output = model(**encoded_input)
            batch_embeddings = mean_pooling(model_output, encoded_input['attention_mask'])
        all_embeddings.append(batch_embeddings.squeeze().numpy())
    return np.vstack(all_embeddings)

def create_faiss_index(db_path, index_path, model_name="sentence-transformers/all-MiniLM-L6-v2"):
    """Create and populate Faiss index from database"""
    try:
        # Connect to database
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Fetch all parts
        cursor.execute("SELECT id, product_name FROM parts WHERE product_name IS NOT NULL AND product_name != ''")
        parts = cursor.fetchall()
        conn.close()
        
        if len(parts) == 0:
            print("No parts found in database")
            return False
        
        print(f"Found {len(parts)} parts to index")
        
        # Load model
        tokenizer, model = load_model(model_name)
        
        # Generate embeddings
        print("Generating embeddings...")
        texts = [part[1] for part in parts]
        ids = [part[0] for part in parts]
        
        embeddings = generate_embeddings_batch(texts, tokenizer, model)
        
        # Normalize embeddings for cosine similarity
        embeddings = embeddings / np.linalg.norm(embeddings, axis=1, keepdims=True)
        
        # Create Faiss index
        dimension = embeddings.shape[1]
        index = faiss.IndexFlatIP(dimension)  # Inner product for cosine similarity
        index.add_with_ids(embeddings, np.array(ids, dtype=np.int64))
        
        # Save index
        faiss.write_index(index, index_path)
        
        # Save metadata
        metadata = {
            "dimension": dimension,
            "count": len(parts),
            "model": model_name,
            "created_at": time.time()
        }
        
        with open(index_path + ".meta", "w") as f:
            json.dump(metadata, f)
        
        print(f"Index created with {len(parts)} embeddings")
        print(f"Index saved to: {index_path}")
        
        return True
        
    except Exception as e:
        print(f"Error creating index: {str(e)}")
        return False

def search_faiss_index(query, index_path, model_name="sentence-transformers/all-MiniLM-L6-v2", top_k=10, threshold=0.0):
    """Search in Faiss index"""
    try:
        # Check if index exists
        if not os.path.exists(index_path):
            return {"error": "Index not found"}
        
        # Load model
        tokenizer, model = load_model(model_name)
        
        # Generate query embedding
        query_embedding = generate_embedding(query, tokenizer, model)
        query_embedding = query_embedding / np.linalg.norm(query_embedding)  # Normalize
        
        # Load index
        index = faiss.read_index(index_path)
        
        # Search
        scores, ids = index.search(np.array([query_embedding]), min(top_k, index.ntotal))
        
        # Connect to database to get part details
        conn = sqlite3.connect("purchase_data.db")
        cursor = conn.cursor()
        
        results = []
        for i, score in enumerate(scores[0]):
            if score >= threshold:
                part_id = int(ids[0][i])
                cursor.execute("SELECT id, product_id, product_code, product_name FROM parts WHERE id = ?", (part_id,))
                part = cursor.fetchone()
                
                if part:
                    results.append({
                        "product_code": part[2],
                        "product_name": part[3],
                        "score": float(score),
                        "part": {
                            "id": part[0],
                            "product_id": part[1],
                            "product_code": part[2],
                            "product_name": part[3]
                        }
                    })
        
        conn.close()
        
        return {"results": results}
        
    except Exception as e:
        return {"error": str(e)}

def get_index_stats(index_path):
    """Get index statistics"""
    try:
        if not os.path.exists(index_path):
            return {"error": "Index not found"}
        
        # Load metadata
        meta_path = index_path + ".meta"
        if os.path.exists(meta_path):
            with open(meta_path, "r") as f:
                metadata = json.load(f)
            return metadata
        
        # Try to load index directly
        index = faiss.read_index(index_path)
        return {
            "dimension": index.d,
            "count": index.ntotal,
            "index_exists": True
        }
        
    except Exception as e:
        return {"error": str(e)}

def delete_index(index_path):
    """Delete Faiss index"""
    try:
        if os.path.exists(index_path):
            os.remove(index_path)
        if os.path.exists(index_path + ".meta"):
            os.remove(index_path + ".meta")
        return True
    except Exception as e:
        print(f"Error deleting index: {str(e)}")
        return False

if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    
    if command == "create":
        db_path = sys.argv[2] if len(sys.argv) > 2 else "purchase_data.db"
        index_path = sys.argv[3] if len(sys.argv) > 3 else "faiss_data/faiss_index.index"
        model_name = sys.argv[4] if len(sys.argv) > 4 else "sentence-transformers/all-MiniLM-L6-v2"
        
        success = create_faiss_index(db_path, index_path, model_name)
        print(json.dumps({"success": success}))
        
    elif command == "search":
        query = sys.argv[2] if len(sys.argv) > 2 else ""
        index_path = sys.argv[3] if len(sys.argv) > 3 else "faiss_data/faiss_index.index"
        model_name = sys.argv[4] if len(sys.argv) > 4 else "sentence-transformers/all-MiniLM-L6-v2"
        top_k = int(sys.argv[5]) if len(sys.argv) > 5 else 10
        threshold = float(sys.argv[6]) if len(sys.argv) > 6 else 0.0
        
        result = search_faiss_index(query, index_path, model_name, top_k, threshold)
        print(json.dumps(result))
        
    elif command == "stats":
        index_path = sys.argv[2] if len(sys.argv) > 2 else "faiss_data/faiss_index.index"
        stats = get_index_stats(index_path)
        print(json.dumps(stats))
        
    elif command == "delete":
        index_path = sys.argv[2] if len(sys.argv) > 2 else "faiss_data/faiss_index.index"
        success = delete_index(index_path)
        print(json.dumps({"success": success}))
        
    else:
        print("Usage:")
        print("  python faiss_manager.py create <db_path> <index_path> <model>")
        print("  python faiss_manager.py search <query> <index_path> <model> <top_k> <threshold>")
        print("  python faiss_manager.py stats <index_path>")
        print("  python faiss_manager.py delete <index_path>")
`

	err := ioutil.WriteFile(scriptPath, []byte(script), 0755)
	if err != nil {
		log.Printf("Failed to create Faiss Python script: %v", err)
	}
}

// CreateIndex creates Faiss index from database
func (fs *FaissService) CreateIndex(modelName string) error {
	fs.mutex.Lock()
	defer fs.mutex.Unlock()

	log.Printf("Creating Faiss index with model: %s", modelName)

	// Run Python script to create index
	cmd := exec.Command("python3", fs.pythonScript, "create", "purchase_data.db", fs.indexPath, modelName)
	cmd.Dir = "."
	
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("failed to create Faiss index: %v, output: %s", err, string(output))
	}

	log.Printf("Faiss index creation output: %s", string(output))

	// Parse response to check success
	var response map[string]interface{}
	if err := json.Unmarshal(output, &response); err != nil {
		log.Printf("Warning: Failed to parse Python response: %v", err)
	} else if success, ok := response["success"].(bool); ok && success {
		fs.isIndexed = true
		return nil
	}

	fs.isIndexed = true
	return nil
}

// SearchIndex searches in Faiss index
func (fs *FaissService) SearchIndex(query string, topK int, threshold float64) ([]RAGSearchResult, error) {
	fs.mutex.RLock()
	defer fs.mutex.RUnlock()

	if !fs.isIndexed {
		return nil, fmt.Errorf("Faiss index not created")
	}

	log.Printf("Searching Faiss index: query='%s', topK=%d, threshold=%.2f", query, topK, threshold)

	// Run Python script to search
	cmd := exec.Command("python3", fs.pythonScript, "search", query, fs.indexPath, fs.model, 
		strconv.Itoa(topK), fmt.Sprintf("%.2f", threshold))
	cmd.Dir = "."
	
	output, err := cmd.CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("failed to search Faiss index: %v, output: %s", err, string(output))
	}

	// Parse response
	var response map[string]interface{}
	if err := json.Unmarshal(output, &response); err != nil {
		return nil, fmt.Errorf("failed to parse search response: %v", err)
	}

	if errorMsg, ok := response["error"].(string); ok {
		return nil, fmt.Errorf("search error: %s", errorMsg)
	}

	resultsData, ok := response["results"].([]interface{})
	if !ok {
		return nil, fmt.Errorf("invalid response format")
	}

	var results []RAGSearchResult
	for _, item := range resultsData {
		resultMap, ok := item.(map[string]interface{})
		if !ok {
			continue
		}

		productCode, _ := resultMap["product_code"].(float64)
		productName, _ := resultMap["product_name"].(string)
		score, _ := resultMap["score"].(float64)
		
		var part Part
		if partData, ok := resultMap["part"].(map[string]interface{}); ok {
			part.ID = int(partData["id"].(float64))
			part.ProductID = int(partData["product_id"].(float64))
			part.ProductCode = int(partData["product_code"].(float64))
			part.ProductName, _ = partData["product_name"].(string)
		}

		results = append(results, RAGSearchResult{
			ProductCode: int(productCode),
			ProductName: productName,
			Score:       score,
			Part:        part,
		})
	}

	return results, nil
}

// GetIndexStats gets Faiss index statistics
func (fs *FaissService) GetIndexStats() (map[string]interface{}, error) {
	fs.mutex.RLock()
	defer fs.mutex.RUnlock()

	// Run Python script to get stats
	cmd := exec.Command("python3", fs.pythonScript, "stats", fs.indexPath)
	cmd.Dir = "."
	
	output, err := cmd.CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("failed to get Faiss stats: %v, output: %s", err, string(output))
	}

	// Parse response
	var stats map[string]interface{}
	if err := json.Unmarshal(output, &stats); err != nil {
		return nil, fmt.Errorf("failed to parse stats response: %v", err)
	}

	// Add database stats
	var totalParts int
	fs.db.QueryRow("SELECT COUNT(*) FROM parts").Scan(&totalParts)
	
	stats["total_parts"] = totalParts
	stats["use_faiss"] = true
	stats["index_path"] = fs.indexPath
	stats["is_indexed"] = fs.isIndexed

	return stats, nil
}

// DeleteIndex deletes Faiss index
func (fs *FaissService) DeleteIndex() error {
	fs.mutex.Lock()
	defer fs.mutex.Unlock()

	// Run Python script to delete index
	cmd := exec.Command("python3", fs.pythonScript, "delete", fs.indexPath)
	cmd.Dir = "."
	
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("failed to delete Faiss index: %v, output: %s", err, string(output))
	}

	fs.isIndexed = false
	return nil
}

// CheckIndex checks if Faiss index exists
func (fs *FaissService) CheckIndex() bool {
	if _, err := os.Stat(fs.indexPath); os.IsNotExist(err) {
		return false
	}
	return true
}

// Initialize Faiss service
func InitializeFaissService(db *sql.DB) (*FaissService, error) {
	faissService := NewFaissService(db)
	
	// Check if index exists
	if faissService.CheckIndex() {
		faissService.isIndexed = true
		log.Println("Existing Faiss index found")
	}

	return faissService, nil
}

// Global Faiss service instance
var faissService *FaissService

// Enhanced RAG search handler using Faiss
func ragSearchFaissHandler(c *gin.Context) {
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

	results, err := faissService.SearchIndex(req.Query, req.TopK, req.Threshold)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	took := time.Since(startTime)

	response := RAGSearchResponse{
		Query:   req.Query,
		Results: results,
		Total:   len(results),
		Model:   "Faiss-" + faissService.model,
		Took:    took.String(),
	}

	c.JSON(http.StatusOK, response)
}

// Create Faiss embeddings handler
func createFaissEmbeddingsHandler(c *gin.Context) {
	var req CreateEmbeddingsRequest
	
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	model := req.Model
	if model == "" {
		model = "sentence-transformers/all-MiniLM-L6-v2"
	}

	err := faissService.CreateIndex(model)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Faiss embeddings created successfully",
		"model":   model,
		"use_faiss": true,
	})
}

// Get Faiss stats handler
func faissStatsHandler(c *gin.Context) {
	stats, err := faissService.GetIndexStats()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, stats)
}

// Delete Faiss embeddings handler
func deleteFaissEmbeddingsHandler(c *gin.Context) {
	err := faissService.DeleteIndex()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Faiss embeddings deleted successfully"})
}