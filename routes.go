package main

import (
	"database/sql"

	"github.com/gin-gonic/gin"
)

func setupRoutes(r *gin.Engine, db *sql.DB) {
	// Public routes
	public := r.Group("/api")
	{
		public.POST("/auth/register", registerHandler(db))
		public.POST("/auth/login", loginHandler(db))
		
		// Parts search (public for now, can be restricted if needed)
		public.GET("/parts/search", searchPartsHandler(db))
		public.GET("/parts/search-by-request", searchByRequestNumberHandler(db))
		public.GET("/parts/:product_code", getPartHandler(db))
		public.GET("/parts/:product_code/price-history", getPartPriceHistoryHandler(db))
		public.GET("/parts/:product_code/ml-prediction", getMLPredictionHandler(db))
		public.GET("/parts/hierarchy/:product_code", getPartHierarchyHandler(db))
		
		// RAG Search endpoints
		public.POST("/rag/search", ragSearchHandler)
		public.POST("/rag/search-go", ragSearchGoHandler)
		public.GET("/embeddings/stats", embeddingStatsHandler)
		public.GET("/go-vectors/stats", goVectorsStatsHandler)
		public.GET("/go-vectors/diagnostic", goVectorsDiagnosticHandler)
		
		// Exchange Rates (public - display only)
		public.GET("/exchange-rates", getExchangeRatesHandler(db))
		public.GET("/exchange-rates/stats", getExchangeRateStatsHandler(db))
		
		// BI Dashboard analytics (public)
		public.GET("/analytics/buy-price-by-year", getBuyPriceByYearHandler(db))
		public.GET("/analytics/buy-by-month", getBuyByMonthHandler(db))
		public.GET("/analytics/top-requests", getTopRequestsHandler(db))
		public.GET("/analytics/top-items", getTopItemsHandler(db))
		public.GET("/analytics/recent-items", getRecentItemsHandler(db))
		public.GET("/analytics/summary", getAnalyticsSummaryHandler(db))
	}

	// Protected routes
	protected := r.Group("/api")
	protected.Use(authMiddleware())
	{
		// User management
		protected.GET("/auth/me", meHandler(db))

		// Estimation lists
		protected.GET("/estimations", getEstimationListsHandler(db))
		protected.POST("/estimations", createEstimationListHandler(db))
		protected.GET("/estimations/:id", getEstimationListHandler(db))
		protected.DELETE("/estimations/:id", deleteEstimationListHandler(db))
		
		// Estimation items
		protected.POST("/estimations/:id/items", addEstimationItemHandler(db))
		protected.PUT("/estimations/items/:itemId", updateEstimationItemHandler(db))
		protected.DELETE("/estimations/items/:itemId", deleteEstimationItemHandler(db))
		
		// Calculation
		protected.POST("/estimations/:id/calculate", calculateEstimationHandler(db))
		
		// Exchange Rates Management (protected - create/update/delete)
		protected.GET("/exchange-rates/:id", getExchangeRateHandler(db))
		protected.POST("/exchange-rates", createExchangeRateHandler(db))
		protected.PUT("/exchange-rates/:id", updateExchangeRateHandler(db))
		protected.DELETE("/exchange-rates/:id", deleteExchangeRateHandler(db))
	}

	// Admin routes (admin only)
	admin := r.Group("/api/admin")
	admin.Use(authMiddleware())
	admin.Use(adminMiddleware(db))
	{
		// User management
		admin.GET("/users", getUsersHandler(db))
		admin.GET("/users/:id", getUserHandler(db))
		admin.POST("/users", createUserHandler(db))
		admin.PUT("/users/:id", updateUserHandler(db))
		admin.DELETE("/users/:id", deleteUserHandler(db))
		
		// Embedding management
		admin.POST("/embeddings/create", createEmbeddingsHandler)
		admin.POST("/embeddings/create-enhanced", createEmbeddingsEnhancedHandler)
		admin.DELETE("/embeddings/delete", deleteEmbeddingsHandler)
		
		// Go vectors embedding management
		admin.POST("/go-vectors/create", createGoVectorsHandler)
		admin.DELETE("/go-vectors/delete", deleteGoVectorsHandler)
		
		// Ollama management
		admin.POST("/ollama/test", testOllamaConnectionHandler)
		admin.GET("/ollama/models", getOllamaModelsHandler)
		admin.POST("/ollama/pull", pullOllamaModelHandler)
	}

	// Health check
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})
}