package main

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

func getEstimationListsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")

		rows, err := db.Query(`
			SELECT id, user_id, name, created_at 
			FROM estimation_lists 
			WHERE user_id = ? 
			ORDER BY created_at DESC
		`, userID)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		defer rows.Close()

		var lists []EstimationList
		for rows.Next() {
			var list EstimationList
			if err := rows.Scan(&list.ID, &list.UserID, &list.Name, &list.CreatedAt); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan list"})
				return
			}
			lists = append(lists, list)
		}

		// Always return an array, even if empty
		if lists == nil {
			lists = []EstimationList{}
		}

		c.JSON(http.StatusOK, lists)
	}
}

func createEstimationListHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")

		var req struct {
			Name string `json:"name" binding:"required"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		result, err := db.Exec("INSERT INTO estimation_lists (user_id, name) VALUES (?, ?)", userID, req.Name)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create list"})
			return
		}

		listID, _ := result.LastInsertId()

		var list EstimationList
		err = db.QueryRow("SELECT id, user_id, name, created_at FROM estimation_lists WHERE id = ?", listID).
			Scan(&list.ID, &list.UserID, &list.Name, &list.CreatedAt)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve list"})
			return
		}

		c.JSON(http.StatusCreated, list)
	}
}

func getEstimationListHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		listIDStr := c.Param("id")
		listID, err := strconv.Atoi(listIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid list ID"})
			return
		}

		// Verify ownership
		var list EstimationList
		err = db.QueryRow(`
			SELECT id, user_id, name, created_at 
			FROM estimation_lists 
			WHERE id = ? AND user_id = ?
		`, listID, userID).
			Scan(&list.ID, &list.UserID, &list.Name, &list.CreatedAt)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "List not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get items
		rows, err := db.Query(`
			SELECT ei.id, ei.list_id, ei.product_code, ei.quantity, ei.unit_price, ei.notes,
			       p.product_name
			FROM estimation_items ei
			JOIN parts p ON ei.product_code = p.product_code
			WHERE ei.list_id = ?
			ORDER BY ei.id
		`, listID)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get items"})
			return
		}
		defer rows.Close()

		type ItemWithDescription struct {
			EstimationItem
			ProductName string `json:"product_name"`
		}

		var items []ItemWithDescription
		for rows.Next() {
			var item ItemWithDescription
			if err := rows.Scan(&item.ID, &item.ListID, &item.ProductCode, &item.Quantity, 
				&item.UnitPrice, &item.Notes, &item.ProductName); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan item"})
				return
			}
			items = append(items, item)
		}

		// Ensure items is always an array, even if empty
		if items == nil {
			items = []ItemWithDescription{}
		}

		c.JSON(http.StatusOK, gin.H{
			"list":  list,
			"items": items,
		})
	}
}

func addEstimationItemHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		listIDStr := c.Param("id")
		listID, err := strconv.Atoi(listIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid list ID"})
			return
		}

		// Verify ownership
		var list EstimationList
		err = db.QueryRow("SELECT id FROM estimation_lists WHERE id = ? AND user_id = ?", listID, userID).
			Scan(&list.ID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "List not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		var item EstimationItem
		if err := c.ShouldBindJSON(&item); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Verify part exists
		var part Part
		err = db.QueryRow("SELECT product_code FROM parts WHERE product_code = ?", item.ProductCode).
			Scan(&part.ProductCode)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Part not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		result, err := db.Exec(`
			INSERT INTO estimation_items (list_id, product_code, quantity, unit_price, notes)
			VALUES (?, ?, ?, ?, ?)
		`, listID, item.ProductCode, item.Quantity, item.UnitPrice, item.Notes)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to add item"})
			return
		}

		itemID, _ := result.LastInsertId()
		item.ID = int(itemID)
		item.ListID = listID

		c.JSON(http.StatusCreated, item)
	}
}

func updateEstimationItemHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		itemIDStr := c.Param("itemId")
		itemID, err := strconv.Atoi(itemIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid item ID"})
			return
		}

		var req struct {
			Quantity int `json:"quantity" binding:"required"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			fmt.Printf("JSON binding error: %v\n", err)
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Verify ownership through list
		var listID int
		err = db.QueryRow(`
			SELECT el.id 
			FROM estimation_lists el
			JOIN estimation_items ei ON el.id = ei.list_id
			WHERE ei.id = ? AND el.user_id = ?
		`, itemID, userID).Scan(&listID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Item not found"})
			return
		} else if err != nil {
			fmt.Printf("Database error in ownership check: %v\n", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		_, err = db.Exec(`
			UPDATE estimation_items 
			SET quantity = ?
			WHERE id = ?
		`, req.Quantity, itemID)
		
		if err != nil {
			fmt.Printf("Database error in update: %v\n", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update item"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "Item updated successfully"})
	}
}

func calculateEstimationHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		listIDStr := c.Param("id")
		listID, err := strconv.Atoi(listIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid list ID"})
			return
		}

		// Verify ownership
		var list EstimationList
		err = db.QueryRow("SELECT id FROM estimation_lists WHERE id = ? AND user_id = ?", listID, userID).
			Scan(&list.ID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "List not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Get items
		rows, err := db.Query(`
			SELECT ei.product_code, ei.quantity, ei.unit_price, p.product_name
			FROM estimation_items ei
			JOIN parts p ON ei.product_code = p.product_code
			WHERE ei.list_id = ?
		`, listID)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get items"})
			return
		}
		defer rows.Close()

		// Get current exchange rate
		var exchangeRate float64
		err = db.QueryRow(`
			SELECT price_avg 
			FROM exchange_rates 
			WHERE price_avg > 0
			ORDER BY date_gregorian DESC 
			LIMIT 1
		`).Scan(&exchangeRate)
		
		if err != nil {
			exchangeRate = 50000 // Fallback rate if no exchange rates exist
		}

		var result EstimationResult
		result.CalculatedAt = time.Now()
		result.Currency = "USD"
		result.ExchangeRate = exchangeRate

		var totalCostIRR float64
		var totalCostUSD float64
		
		for rows.Next() {
			var item EstimationItemResult
			var quantity, unitPriceIRR float64
			
			if err := rows.Scan(&item.PartCode, &quantity, &unitPriceIRR, &item.Description); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan item"})
				return
			}

			item.Quantity = quantity
			
			// If unit price is not provided, get latest price from transactions
			if unitPriceIRR == 0 {
				var transactionDate string
				err = db.QueryRow(`
					SELECT unit_price, 
					       COALESCE(purchase_date_shamsi, request_date_shamsi) as transaction_date
					FROM inventory_transactions 
					WHERE part_id = ? AND unit_price IS NOT NULL AND unit_price > 0
					ORDER BY 
					  CASE WHEN purchase_date_shamsi IS NOT NULL THEN purchase_date_shamsi 
					       ELSE request_date_shamsi END DESC,
					  request_date_gregorian DESC 
					LIMIT 1
				`, item.PartCode).Scan(&unitPriceIRR, &transactionDate)
				
				if err == nil {
					
					// Get historical exchange rate for the transaction date
					var historicalExchangeRate float64
					err = db.QueryRow(`
						SELECT price_avg 
						FROM exchange_rates 
						WHERE date_shamsi = ? OR date_shamsi = REPLACE(?, '/', '-') OR date_shamsi LIKE ?
						ORDER BY date_gregorian DESC 
						LIMIT 1
					`, transactionDate, transactionDate, transactionDate+"%").Scan(&historicalExchangeRate)
					
					if err != nil {
						// If no historical rate found, use current rate
						historicalExchangeRate = exchangeRate
					} else {
						// Convert historical IRR to current equivalent
						// Historical USD = historical IRR / historical exchange rate
						// Current IRR = historical USD * current exchange rate
						historicalUSD := unitPriceIRR / historicalExchangeRate
						unitPriceIRR = historicalUSD * exchangeRate
					}
					
					item.PriceSource = fmt.Sprintf("Latest transaction (converted from %s)", transactionDate)
				} else {
					item.PriceSource = "No price data"
					unitPriceIRR = 0
				}
			} else {
				item.PriceSource = "Manual entry"
			}

			// Calculate both IRR and USD prices
			item.UnitPriceIRR = unitPriceIRR
			item.UnitPriceUSD = unitPriceIRR / exchangeRate
			item.TotalPriceIRR = unitPriceIRR * quantity
			item.TotalPriceUSD = item.UnitPriceUSD * quantity
			
			totalCostIRR += item.TotalPriceIRR
			totalCostUSD += item.TotalPriceUSD

			result.Items = append(result.Items, item)
		}

		result.TotalCostIRR = totalCostIRR
		result.TotalCostUSD = totalCostUSD

		c.JSON(http.StatusOK, result)
	}
}

func deleteEstimationListHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		listIDStr := c.Param("id")
		listID, err := strconv.Atoi(listIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid list ID"})
			return
		}

		// Verify ownership
		var list EstimationList
		err = db.QueryRow("SELECT id FROM estimation_lists WHERE id = ? AND user_id = ?", listID, userID).
			Scan(&list.ID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "List not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Start transaction
		tx, err := db.Begin()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
			return
		}
		defer func() {
			if err != nil {
				tx.Rollback()
			}
		}()

		// Delete estimation items first (foreign key constraint)
		_, err = tx.Exec("DELETE FROM estimation_items WHERE list_id = ?", listID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete list items"})
			return
		}

		// Delete the estimation list
		_, err = tx.Exec("DELETE FROM estimation_lists WHERE id = ? AND user_id = ?", listID, userID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete list"})
			return
		}

		// Commit transaction
		err = tx.Commit()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit transaction"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "List deleted successfully"})
	}
}

func deleteEstimationItemHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetInt("userID")
		itemIDStr := c.Param("itemId")
		itemID, err := strconv.Atoi(itemIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid item ID"})
			return
		}

		// Verify ownership through list
		var listID int
		err = db.QueryRow(`
			SELECT el.id 
			FROM estimation_lists el
			JOIN estimation_items ei ON el.id = ei.list_id
			WHERE ei.id = ? AND el.user_id = ?
		`, itemID, userID).Scan(&listID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Item not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		// Delete the estimation item
		_, err = db.Exec("DELETE FROM estimation_items WHERE id = ?", itemID)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete item"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "Item deleted successfully"})
	}
}