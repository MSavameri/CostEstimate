package main

import (
	"database/sql"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

func searchPartsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		query := c.Query("q")
		if query == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Query parameter 'q' is required"})
			return
		}

		rows, err := db.Query(`
			SELECT mesc_code, description, level 
			FROM parts 
			WHERE description LIKE ? OR mesc_code LIKE ?
			ORDER BY level, mesc_code
			LIMIT 50
		`, "%"+query+"%", "%"+query+"%")
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		defer rows.Close()

		var parts []Part
		for rows.Next() {
			var part Part
			if err := rows.Scan(&part.MescCode, &part.Description, &part.Level); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan part"})
				return
			}
			parts = append(parts, part)
		}

		c.JSON(http.StatusOK, parts)
	}
}

func getPartHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		mescCodeStr := c.Param("mesc_code")
		mescCode, err := strconv.Atoi(mescCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid MESC code"})
			return
		}

		var part Part
		err = db.QueryRow("SELECT mesc_code, description, level FROM parts WHERE mesc_code = ?", mescCode).
			Scan(&part.MescCode, &part.Description, &part.Level)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Part not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get recent transactions for this part
		rows, err := db.Query(`
			SELECT transaction_id, mesc_code, issue_date, unit_of_measurement, 
			       quantity, net_price, counterpart
			FROM inventory_transactions 
			WHERE mesc_code = ? 
			ORDER BY issue_date DESC 
			LIMIT 10
		`, mescCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get transactions"})
			return
		}
		defer rows.Close()

		var transactions []InventoryTransaction
		for rows.Next() {
			var trans InventoryTransaction
			if err := rows.Scan(&trans.TransactionID, &trans.MescCode, &trans.IssueDate, 
				&trans.UnitOfMeasurement, &trans.Quantity, &trans.NetPrice, &trans.Counterpart); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan transaction"})
				return
			}
			transactions = append(transactions, trans)
		}

		// Get hierarchy information
		var hierarchy []PartHierarchy
		rows, err = db.Query(`
			SELECT child_mesc, parent_mesc, level_gap 
			FROM part_hierarchy 
			WHERE child_mesc = ? OR parent_mesc = ?
		`, mescCode, mescCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get hierarchy"})
			return
		}
		defer rows.Close()

		for rows.Next() {
			var h PartHierarchy
			if err := rows.Scan(&h.ChildMesc, &h.ParentMesc, &h.LevelGap); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan hierarchy"})
				return
			}
			hierarchy = append(hierarchy, h)
		}

		c.JSON(http.StatusOK, gin.H{
			"part":          part,
			"transactions":  transactions,
			"hierarchy":     hierarchy,
		})
	}
}

func getPartPriceHistoryHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		mescCodeStr := c.Param("mesc_code")
		mescCode, err := strconv.Atoi(mescCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid MESC code"})
			return
		}

		// Get part details
		var part Part
		err = db.QueryRow("SELECT mesc_code, description FROM parts WHERE mesc_code = ?", mescCode).
			Scan(&part.MescCode, &part.Description)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Part not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get price history from transactions
		rows, err := db.Query(`
			SELECT it.issue_date, it.issue_date_shamsi, it.net_price, it.quantity, it.counterpart
			FROM inventory_transactions it
			WHERE it.mesc_code = ? AND it.net_price IS NOT NULL
			ORDER BY it.issue_date DESC
			LIMIT 50
		`, mescCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get price history"})
			return
		}
		defer rows.Close()

		var history []struct {
			Date            string  `json:"date"`
			DateShamsi      string  `json:"date_shamsi"`
			Price           float64 `json:"price"`
			Quantity        float64 `json:"quantity"`
			TransactionType string  `json:"transaction_type"`
			ExchangeRate    float64 `json:"exchange_rate"`
		}

		// Get the latest exchange rate as fallback
		var latestExchangeRate float64
		err = db.QueryRow(`
			SELECT price_avg 
			FROM exchange_rates 
			ORDER BY date_gregorian DESC 
			LIMIT 1
		`).Scan(&latestExchangeRate)
		if err != nil {
			latestExchangeRate = 50000 // Fallback rate if no exchange rates exist
		}

		for rows.Next() {
			var date string
			var dateShamsi string
			var price, quantity float64
			var counterpart string
			
			if err := rows.Scan(&date, &dateShamsi, &price, &quantity, &counterpart); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan transaction"})
				return
			}

			// Get exchange rate for this transaction date (now in YYYY-MM-DD format)
			var exchangeRate float64
			err = db.QueryRow(`
				SELECT price_avg 
				FROM exchange_rates 
				WHERE date_gregorian <= ? 
				ORDER BY date_gregorian DESC 
				LIMIT 1
			`, date).Scan(&exchangeRate)
			
			if err != nil {
				exchangeRate = latestExchangeRate // Use latest rate if no rate found for this date
			}

			history = append(history, struct {
				Date            string  `json:"date"`
				DateShamsi      string  `json:"date_shamsi"`
				Price           float64 `json:"price"`
				Quantity        float64 `json:"quantity"`
				TransactionType string  `json:"transaction_type"`
				ExchangeRate    float64 `json:"exchange_rate"`
			}{
				Date:            date,
				DateShamsi:      dateShamsi,
				Price:           price,
				Quantity:        quantity,
				TransactionType: counterpart,
				ExchangeRate:    exchangeRate,
			})
		}

		// Reverse to show chronological order (oldest first)
		for i, j := 0, len(history)-1; i < j; i, j = i+1, j-1 {
			history[i], history[j] = history[j], history[i]
		}

		c.JSON(http.StatusOK, gin.H{
			"mesc_code":   part.MescCode,
			"description": part.Description,
			"history":     history,
		})
	}
}

func getPartHierarchyHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		mescCodeStr := c.Param("mesc_code")
		mescCode, err := strconv.Atoi(mescCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid MESC code"})
			return
		}

		// Get all children recursively
		rows, err := db.Query(`
			WITH RECURSIVE part_tree AS (
			    SELECT child_mesc, parent_mesc, level_gap, 0 as depth
			    FROM part_hierarchy 
			    WHERE parent_mesc = ?
			    
			    UNION ALL
			    
			    SELECT ph.child_mesc, ph.parent_mesc, ph.level_gap, pt.depth + 1
			    FROM part_hierarchy ph
			    JOIN part_tree pt ON ph.parent_mesc = pt.child_mesc
			)
			SELECT pt.child_mesc, pt.parent_mesc, pt.level_gap, pt.depth,
			       p.description, p.level
			FROM part_tree pt
			JOIN parts p ON pt.child_mesc = p.mesc_code
			ORDER BY pt.depth, pt.child_mesc
		`, mescCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		defer rows.Close()

		type HierarchyNode struct {
			ChildMesc   int    `json:"child_mesc"`
			ParentMesc  int    `json:"parent_mesc"`
			LevelGap    int    `json:"level_gap"`
			Depth       int    `json:"depth"`
			Description string `json:"description"`
			Level       int    `json:"level"`
		}

		var nodes []HierarchyNode
		for rows.Next() {
			var node HierarchyNode
			if err := rows.Scan(&node.ChildMesc, &node.ParentMesc, &node.LevelGap, 
				&node.Depth, &node.Description, &node.Level); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan hierarchy node"})
				return
			}
			nodes = append(nodes, node)
		}

		c.JSON(http.StatusOK, nodes)
	}
}