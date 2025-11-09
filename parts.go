package main

import (
	"database/sql"
	"fmt"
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
			SELECT id, product_id, product_code, product_name 
			FROM parts 
			WHERE product_name LIKE ? OR product_code LIKE ?
			ORDER BY product_code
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
			if err := rows.Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName); err != nil {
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
		productCodeStr := c.Param("product_code")
		productCode, err := strconv.Atoi(productCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid product code"})
			return
		}

		var part Part
		err = db.QueryRow("SELECT id, product_id, product_code, product_name FROM parts WHERE product_code = ?", productCode).
			Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Part not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get recent transactions for this part
		rows, err := db.Query(`
			SELECT request_number, warehouse_document_date, unit_price, 
			       net_amount, measurement_unit, request_quantity, 
			       purchase_date, currency_type, latest_request_status, 
			       part_id, request_date_shamsi, request_date_gregorian, purchase_date_shamsi
			FROM inventory_transactions 
			WHERE part_id = ? 
			ORDER BY 
			  CASE WHEN purchase_date_shamsi IS NOT NULL THEN purchase_date_shamsi 
			       ELSE request_date_shamsi END DESC
			LIMIT 10
		`, productCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get transactions"})
			return
		}
		defer rows.Close()

		var transactions []InventoryTransaction
		for rows.Next() {
			var trans InventoryTransaction
			if err := rows.Scan(&trans.RequestNumber, &trans.WarehouseDocumentDate, &trans.UnitPrice, 
				&trans.NetAmount, &trans.MeasurementUnit, &trans.RequestQuantity, &trans.PurchaseDate,
				&trans.CurrencyType, &trans.LatestRequestStatus, &trans.PartID, &trans.RequestDateShamsi, &trans.RequestDateGregorian, &trans.PurchaseDateShamsi); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan transaction"})
				return
			}
			transactions = append(transactions, trans)
		}

		// Get hierarchy information
		var hierarchy []PartHierarchy
		rows, err = db.Query(`
			SELECT child_product_code, parent_product_code, level_gap 
			FROM part_hierarchy 
			WHERE child_product_code = ? OR parent_product_code = ?
		`, productCode, productCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get hierarchy"})
			return
		}
		defer rows.Close()

		for rows.Next() {
			var h PartHierarchy
			if err := rows.Scan(&h.ChildProductCode, &h.ParentProductCode, &h.LevelGap); err != nil {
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
		productCodeStr := c.Param("product_code")
		productCode, err := strconv.Atoi(productCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid product code"})
			return
		}

		// Get part details
		var part Part
		err = db.QueryRow("SELECT id, product_id, product_code, product_name FROM parts WHERE product_code = ?", productCode).
			Scan(&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Part not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get price history from transactions
		rows, err := db.Query(`
			SELECT it.request_date_gregorian, it.request_date_shamsi, it.purchase_date_shamsi, it.unit_price, it.request_quantity, it.latest_request_status
			FROM inventory_transactions it
			WHERE it.part_id = ? AND it.unit_price IS NOT NULL
			ORDER BY 
			  CASE WHEN it.purchase_date_shamsi IS NOT NULL THEN it.purchase_date_shamsi 
			       ELSE it.request_date_shamsi END DESC
			LIMIT 50
		`, productCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get price history"})
			return
		}
		defer rows.Close()

		var history []struct {
			Date            string  `json:"date"`
			DateShamsi      string  `json:"date_shamsi"`
			PurchaseDateShamsi string  `json:"purchase_date_shamsi"`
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
			var purchaseDateShamsi sql.NullString
			var priceStr string
			var quantityStr string
			var transactionType string
			
			if err := rows.Scan(&date, &dateShamsi, &purchaseDateShamsi, &priceStr, &quantityStr, &transactionType); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan transaction"})
				return
			}

			// Parse price and quantity from strings
			var price, quantity float64
			if priceStr != "" {
				_, err := fmt.Sscanf(priceStr, "%f", &price)
				if err != nil {
					continue // Skip invalid price entries
				}
			}
			if quantityStr != "" {
				_, err := fmt.Sscanf(quantityStr, "%f", &quantity)
				if err != nil {
					quantity = 1 // Default quantity if parsing fails
				}
			}

			// Get exchange rate for this transaction date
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

			// Use purchase date shamsi if available, otherwise fall back to request date shamsi
			var displayDateShamsi string
			if purchaseDateShamsi.Valid && purchaseDateShamsi.String != "" {
				displayDateShamsi = purchaseDateShamsi.String
			} else {
				displayDateShamsi = dateShamsi
			}

			history = append(history, struct {
				Date            string  `json:"date"`
				DateShamsi      string  `json:"date_shamsi"`
				PurchaseDateShamsi string  `json:"purchase_date_shamsi"`
				Price           float64 `json:"price"`
				Quantity        float64 `json:"quantity"`
				TransactionType string  `json:"transaction_type"`
				ExchangeRate    float64 `json:"exchange_rate"`
			}{
				Date:            date,
				DateShamsi:      dateShamsi,
				PurchaseDateShamsi: displayDateShamsi,
				Price:           price,
				Quantity:        quantity,
				TransactionType: func() string {
					if purchaseDateShamsi.Valid && purchaseDateShamsi.String != "" {
						return "Purchase"
					}
					return transactionType
				}(),
				ExchangeRate:    exchangeRate,
			})
		}

		// Reverse to show chronological order (oldest first)
		for i, j := 0, len(history)-1; i < j; i, j = i+1, j-1 {
			history[i], history[j] = history[j], history[i]
		}

		c.JSON(http.StatusOK, gin.H{
			"product_code": part.ProductCode,
			"product_name": part.ProductName,
			"history":      history,
		})
	}
}

func getPartHierarchyHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		productCodeStr := c.Param("product_code")
		productCode, err := strconv.Atoi(productCodeStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid product code"})
			return
		}

		// Get all children recursively
		rows, err := db.Query(`
			WITH RECURSIVE part_tree AS (
			    SELECT child_product_code, parent_product_code, level_gap, 0 as depth
			    FROM part_hierarchy 
			    WHERE parent_product_code = ?
			    
			    UNION ALL
			    
			    SELECT ph.child_product_code, ph.parent_product_code, ph.level_gap, pt.depth + 1
			    FROM part_hierarchy ph
			    JOIN part_tree pt ON ph.parent_product_code = pt.child_product_code
			)
			SELECT pt.child_product_code, pt.parent_product_code, pt.level_gap, pt.depth,
			       p.product_name, p.product_id
			FROM part_tree pt
			JOIN parts p ON pt.child_product_code = p.product_code
			ORDER BY pt.depth, pt.child_product_code
		`, productCode)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		defer rows.Close()

		type HierarchyNode struct {
			ChildProductCode  int    `json:"child_product_code"`
			ParentProductCode int    `json:"parent_product_code"`
			LevelGap          int    `json:"level_gap"`
			Depth             int    `json:"depth"`
			ProductName       string `json:"product_name"`
			ProductID         int    `json:"product_id"`
		}

		var nodes []HierarchyNode
		for rows.Next() {
			var node HierarchyNode
			if err := rows.Scan(&node.ChildProductCode, &node.ParentProductCode, &node.LevelGap, 
				&node.Depth, &node.ProductName, &node.ProductID); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan hierarchy node"})
				return
			}
			nodes = append(nodes, node)
		}

		c.JSON(http.StatusOK, nodes)
	}
}

func searchByRequestNumberHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		requestNumber := c.Query("request_number")
		if requestNumber == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Query parameter 'request_number' is required"})
			return
		}

		// Query inventory_transactions and join with parts to get all parts in the same request
		rows, err := db.Query(`
			SELECT DISTINCT 
				p.id, p.product_id, p.product_code, p.product_name,
				it.request_quantity, it.unit_price, it.measurement_unit
			FROM inventory_transactions it
			JOIN parts p ON it.part_id = p.product_code
			WHERE it.request_number = ?
			ORDER BY p.product_code
		`, requestNumber)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		defer rows.Close()

		type RequestPart struct {
			ID               int     `json:"id"`
			ProductID        int     `json:"product_id"`
			ProductCode      int     `json:"product_code"`
			ProductName      string  `json:"product_name"`
			RequestQuantity  string  `json:"request_quantity"`
			UnitPrice        string  `json:"unit_price"`
			MeasurementUnit  string  `json:"measurement_unit"`
		}

		var parts []RequestPart
		for rows.Next() {
			var part RequestPart
			err := rows.Scan(
				&part.ID, &part.ProductID, &part.ProductCode, &part.ProductName,
				&part.RequestQuantity, &part.UnitPrice, &part.MeasurementUnit,
			)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan part data"})
				return
			}
			parts = append(parts, part)
		}

		c.JSON(http.StatusOK, gin.H{
			"request_number": requestNumber,
			"parts":          parts,
			"total":          len(parts),
		})
	}
}