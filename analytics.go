package main

import (
	"database/sql"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gopkg.in/guregu/null.v4"
)

// Data structures for analytics
type YearlyBuyPrice struct {
	Year         int     `json:"year"`
	CurrencyType string  `json:"currency_type"`
	TotalAmount  float64 `json:"total_amount"`
}

type MonthlyBuy struct {
	Month       string  `json:"month"`
	TotalAmount float64 `json:"total_amount"`
	Count       int     `json:"count"`
}

type TopRequest struct {
	RequestNumber string  `json:"request_number"`
	TotalAmount   float64 `json:"total_amount"`
	ItemCount     int     `json:"item_count"`
}

type TopItem struct {
	ProductCode      string  `json:"product_code"`
	ProductName      string  `json:"product_name"`
	TotalAmount      float64 `json:"total_amount"`
	Quantity         float64 `json:"quantity"`
	TransactionCount int     `json:"transaction_count"`
}

type RecentItem struct {
	ProductCode      string  `json:"product_code"`
	ProductName      string  `json:"product_name"`
	LastPurchaseDate string  `json:"last_purchase_date"`
	UnitPrice        float64 `json:"unit_price"`
	Quantity         float64 `json:"quantity"`
	TotalAmount      float64 `json:"total_amount"`
}

// Analytics handlers
func getBuyPriceByYearHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := `
			SELECT 
				COALESCE(SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 1, 4), 'Unknown') as year,
				COALESCE(it.currency_type, 'Unknown') as currency_type,
				SUM(CAST(COALESCE(it.net_amount, '0') AS REAL)) as total_amount
			FROM inventory_transactions it
			WHERE it.net_amount IS NOT NULL 
				AND it.net_amount != ''
				AND CAST(COALESCE(it.net_amount, '0') AS REAL) > 0
			GROUP BY year, currency_type
			ORDER BY year
		`

		rows, err := db.Query(query)
		if err != nil {
			log.Printf("Error querying yearly buy price: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query data"})
			return
		}
		defer rows.Close()

		var results []YearlyBuyPrice
		for rows.Next() {
			var yearStr, currencyType null.String
			var totalAmount float64

			err := rows.Scan(&yearStr, &currencyType, &totalAmount)
			if err != nil {
				log.Printf("Error scanning yearly buy price: %v", err)
				continue
			}

			year := 0
			if yearStr.Valid && yearStr.String != "Unknown" {
				if parsedYear, err := strconv.Atoi(yearStr.String); err == nil {
					year = parsedYear
				}
			}

			results = append(results, YearlyBuyPrice{
				Year:         year,
				CurrencyType: currencyType.ValueOrZero(),
				TotalAmount:  totalAmount,
			})
		}

		c.JSON(http.StatusOK, results)
	}
}

func getBuyByMonthHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := `
			SELECT 
				CASE 
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '01' THEN 'Jan'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '02' THEN 'Feb'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '03' THEN 'Mar'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '04' THEN 'Apr'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '05' THEN 'May'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '06' THEN 'Jun'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '07' THEN 'Jul'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '08' THEN 'Aug'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '09' THEN 'Sep'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '10' THEN 'Oct'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '11' THEN 'Nov'
					WHEN SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 6, 2) = '12' THEN 'Dec'
					ELSE 'Unknown'
				END as month,
				SUM(CAST(COALESCE(it.net_amount, '0') AS REAL)) as total_amount,
				COUNT(*) as count
			FROM inventory_transactions it
			WHERE it.net_amount IS NOT NULL 
				AND it.net_amount != ''
				AND CAST(COALESCE(it.net_amount, '0') AS REAL) > 0
				AND SUBSTR(COALESCE(it.purchase_date, it.request_date_gregorian), 1, 4) = strftime('%Y', 'now')
			GROUP BY month
			ORDER BY 
				CASE 
					WHEN month = 'Jan' THEN 1
					WHEN month = 'Feb' THEN 2
					WHEN month = 'Mar' THEN 3
					WHEN month = 'Apr' THEN 4
					WHEN month = 'May' THEN 5
					WHEN month = 'Jun' THEN 6
					WHEN month = 'Jul' THEN 7
					WHEN month = 'Aug' THEN 8
					WHEN month = 'Sep' THEN 9
					WHEN month = 'Oct' THEN 10
					WHEN month = 'Nov' THEN 11
					WHEN month = 'Dec' THEN 12
					ELSE 13
				END
		`

		rows, err := db.Query(query)
		if err != nil {
			log.Printf("Error querying monthly buy: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query data"})
			return
		}
		defer rows.Close()

		var results []MonthlyBuy
		for rows.Next() {
			var monthlyBuy MonthlyBuy
			err := rows.Scan(&monthlyBuy.Month, &monthlyBuy.TotalAmount, &monthlyBuy.Count)
			if err != nil {
				log.Printf("Error scanning monthly buy: %v", err)
				continue
			}
			results = append(results, monthlyBuy)
		}

		c.JSON(http.StatusOK, results)
	}
}

func getTopRequestsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := `
			SELECT 
				COALESCE(it.request_number, 'Unknown') as request_number,
				SUM(CAST(COALESCE(it.net_amount, '0') AS REAL)) as total_amount,
				COUNT(*) as item_count
			FROM inventory_transactions it
			WHERE it.net_amount IS NOT NULL 
				AND it.net_amount != ''
				AND CAST(COALESCE(it.net_amount, '0') AS REAL) > 0
				AND it.request_number IS NOT NULL
				AND it.request_number != ''
			GROUP BY request_number
			ORDER BY total_amount DESC
			LIMIT 10
		`

		rows, err := db.Query(query)
		if err != nil {
			log.Printf("Error querying top requests: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query data"})
			return
		}
		defer rows.Close()

		var results []TopRequest
		for rows.Next() {
			var topRequest TopRequest
			err := rows.Scan(&topRequest.RequestNumber, &topRequest.TotalAmount, &topRequest.ItemCount)
			if err != nil {
				log.Printf("Error scanning top request: %v", err)
				continue
			}
			results = append(results, topRequest)
		}

		// Get total count of distinct request numbers
		var totalRequests int
		countQuery := `
			SELECT COUNT(DISTINCT request_number) 
			FROM inventory_transactions 
			WHERE request_number IS NOT NULL AND request_number != ''
		`
		err = db.QueryRow(countQuery).Scan(&totalRequests)
		if err != nil {
			log.Printf("Error counting total requests: %v", err)
			totalRequests = 0
		}

		// Return both top requests and total count
		c.JSON(http.StatusOK, gin.H{
			"top_requests":    results,
			"total_requests":  totalRequests,
		})
	}
}

func getTopItemsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := `
			SELECT 
				COALESCE(CAST(it.part_id AS TEXT), 'Unknown') as product_code,
				COALESCE(p.product_name, 'Unknown Product') as product_name,
				SUM(CAST(COALESCE(it.net_amount, '0') AS REAL)) as total_amount,
				SUM(CAST(COALESCE(it.request_quantity, '0') AS REAL)) as quantity,
				COUNT(*) as transaction_count
			FROM inventory_transactions it
			LEFT JOIN parts p ON CAST(it.part_id AS INTEGER) = p.product_code
			WHERE it.net_amount IS NOT NULL 
				AND it.net_amount != ''
				AND CAST(COALESCE(it.net_amount, '0') AS REAL) > 0
				AND it.part_id IS NOT NULL
			GROUP BY product_code, product_name
			ORDER BY total_amount DESC
			LIMIT 10
		`

		rows, err := db.Query(query)
		if err != nil {
			log.Printf("Error querying top items: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query data"})
			return
		}
		defer rows.Close()

		var results []TopItem
		for rows.Next() {
			var topItem TopItem
			err := rows.Scan(&topItem.ProductCode, &topItem.ProductName, &topItem.TotalAmount, &topItem.Quantity, &topItem.TransactionCount)
			if err != nil {
				log.Printf("Error scanning top item: %v", err)
				continue
			}
			results = append(results, topItem)
		}

		// Get total count of distinct items from parts table
		var totalItems int
		countQuery := `SELECT COUNT(*) FROM parts`
		err = db.QueryRow(countQuery).Scan(&totalItems)
		if err != nil {
			log.Printf("Error counting total items: %v", err)
			totalItems = 0
		}

		// Return both top items and total count
		c.JSON(http.StatusOK, gin.H{
			"top_items":   results,
			"total_items": totalItems,
		})
	}
}

func getRecentItemsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := `
			SELECT 
				COALESCE(CAST(it.part_id AS TEXT), 'Unknown') as product_code,
				COALESCE(p.product_name, 'Unknown Product') as product_name,
				COALESCE(it.purchase_date, it.request_date_gregorian) as last_purchase_date,
				CAST(COALESCE(it.unit_price, '0') AS REAL) as unit_price,
				CAST(COALESCE(it.request_quantity, '0') AS REAL) as quantity,
				CAST(COALESCE(it.net_amount, '0') AS REAL) as total_amount
			FROM inventory_transactions it
			LEFT JOIN parts p ON CAST(it.part_id AS INTEGER) = p.product_code
			WHERE it.net_amount IS NOT NULL 
				AND it.net_amount != ''
				AND CAST(COALESCE(it.net_amount, '0') AS REAL) > 0
				AND it.part_id IS NOT NULL
				AND (it.purchase_date IS NOT NULL OR it.request_date_gregorian IS NOT NULL)
			ORDER BY 
				CASE 
					WHEN it.purchase_date IS NOT NULL THEN it.purchase_date
					ELSE it.request_date_gregorian
				END DESC
			LIMIT 10
		`

		rows, err := db.Query(query)
		if err != nil {
			log.Printf("Error querying recent items: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query data"})
			return
		}
		defer rows.Close()

		var results []RecentItem
		for rows.Next() {
			var recentItem RecentItem
			err := rows.Scan(&recentItem.ProductCode, &recentItem.ProductName, &recentItem.LastPurchaseDate, &recentItem.UnitPrice, &recentItem.Quantity, &recentItem.TotalAmount)
			if err != nil {
				log.Printf("Error scanning recent item: %v", err)
				continue
			}
			results = append(results, recentItem)
		}

		c.JSON(http.StatusOK, results)
	}
}
// AnalyticsSummary model
type AnalyticsSummary struct {
	TotalRequests       int `json:"total_requests"`
	TotalItems          int `json:"total_items"`
	MonthlyTransactions int `json:"monthly_transactions"`
	RecentPurchases     int `json:"recent_purchases"`
}

// Analytics summary handler
func getAnalyticsSummaryHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		// Get total count of distinct request numbers
		var totalRequests int
		requestQuery := `
			SELECT COUNT(DISTINCT request_number) 
			FROM inventory_transactions 
			WHERE request_number IS NOT NULL AND request_number != ''
		`
		err := db.QueryRow(requestQuery).Scan(&totalRequests)
		if err != nil {
			log.Printf("Error counting total requests: %v", err)
			totalRequests = 0
		}

		// Get total count of items from parts table
		var totalItems int
		itemsQuery := `SELECT COUNT(*) FROM parts`
		err = db.QueryRow(itemsQuery).Scan(&totalItems)
		if err != nil {
			log.Printf("Error counting total items: %v", err)
			totalItems = 0
		}

		// Get monthly transactions count for current year
		var monthlyTransactions int
		monthlyQuery := `
			SELECT COUNT(*) 
			FROM inventory_transactions 
			WHERE net_amount IS NOT NULL 
				AND net_amount != ''
				AND CAST(COALESCE(net_amount, '0') AS REAL) > 0
				AND SUBSTR(COALESCE(purchase_date, request_date_gregorian), 1, 4) = strftime('%Y', 'now')
		`
		err = db.QueryRow(monthlyQuery).Scan(&monthlyTransactions)
		if err != nil {
			log.Printf("Error counting monthly transactions: %v", err)
			monthlyTransactions = 0
		}

		// Get recent purchases count (last 10)
		var recentPurchases = 10 // This is always 10 by definition of query

		summary := AnalyticsSummary{
			TotalRequests:       totalRequests,
			TotalItems:          totalItems,
			MonthlyTransactions: monthlyTransactions,
			RecentPurchases:     recentPurchases,
		}

		c.JSON(http.StatusOK, summary)
	}
}
