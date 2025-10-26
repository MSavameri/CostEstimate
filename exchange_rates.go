package main

import (
	"database/sql"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

// Get all exchange rates
func getExchangeRatesHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		rows, err := db.Query(`
			SELECT id, date_shamsi, date_gregorian, source, price_avg
			FROM exchange_rates
			ORDER BY date_gregorian DESC
		`)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get exchange rates"})
			return
		}
		defer rows.Close()

		var rates []ExchangeRate
		for rows.Next() {
			var rate ExchangeRate
			if err := rows.Scan(&rate.ID, &rate.DateShamsi, &rate.DateGregorian, &rate.Source, &rate.PriceAvg); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan exchange rate"})
				return
			}
			rates = append(rates, rate)
		}

		// Always return an array, even if empty
		if rates == nil {
			rates = []ExchangeRate{}
		}

		c.JSON(http.StatusOK, rates)
	}
}

// Get exchange rate by ID
func getExchangeRateHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		var rate ExchangeRate
		err = db.QueryRow(`
			SELECT id, date_shamsi, date_gregorian, source, price_avg
			FROM exchange_rates
			WHERE id = ?
		`, id).Scan(&rate.ID, &rate.DateShamsi, &rate.DateGregorian, &rate.Source, &rate.PriceAvg)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Exchange rate not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		c.JSON(http.StatusOK, rate)
	}
}

// Create new exchange rate
func createExchangeRateHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req struct {
			DateShamsi   string  `json:"date_shamsi" binding:"required"`
			DateGregorian string  `json:"date_gregorian" binding:"required"`
			Source       string  `json:"source" binding:"required"`
			PriceAvg     float64 `json:"price_avg" binding:"required"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Check if exchange rate already exists for this date and source
		var existingID int
		err := db.QueryRow(`
			SELECT id FROM exchange_rates 
			WHERE date_shamsi = ? AND source = ?
		`, req.DateShamsi, req.Source).Scan(&existingID)
		
		if err == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Exchange rate already exists for this date and source"})
			return
		}

		result, err := db.Exec(`
			INSERT INTO exchange_rates (date_shamsi, date_gregorian, source, price_avg)
			VALUES (?, ?, ?, ?)
		`, req.DateShamsi, req.DateGregorian, req.Source, req.PriceAvg)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create exchange rate"})
			return
		}

		id, _ := result.LastInsertId()

		var rate ExchangeRate
		err = db.QueryRow(`
			SELECT id, date_shamsi, date_gregorian, source, price_avg
			FROM exchange_rates
			WHERE id = ?
		`, id).Scan(&rate.ID, &rate.DateShamsi, &rate.DateGregorian, &rate.Source, &rate.PriceAvg)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve created exchange rate"})
			return
		}

		c.JSON(http.StatusCreated, rate)
	}
}

// Update exchange rate
func updateExchangeRateHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		var req struct {
			DateShamsi   string  `json:"date_shamsi"`
			DateGregorian string  `json:"date_gregorian"`
			Source       string  `json:"source"`
			PriceAvg     float64 `json:"price_avg"`
		}

		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// Check if exchange rate exists
		var existingID int
		err = db.QueryRow("SELECT id FROM exchange_rates WHERE id = ?", id).Scan(&existingID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Exchange rate not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		_, err = db.Exec(`
			UPDATE exchange_rates 
			SET date_shamsi = ?, date_gregorian = ?, source = ?, price_avg = ?
			WHERE id = ?
		`, req.DateShamsi, req.DateGregorian, req.Source, req.PriceAvg, id)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update exchange rate"})
			return
		}

		var rate ExchangeRate
		err = db.QueryRow(`
			SELECT id, date_shamsi, date_gregorian, source, price_avg
			FROM exchange_rates
			WHERE id = ?
		`, id).Scan(&rate.ID, &rate.DateShamsi, &rate.DateGregorian, &rate.Source, &rate.PriceAvg)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve updated exchange rate"})
			return
		}

		c.JSON(http.StatusOK, rate)
	}
}

// Delete exchange rate
func deleteExchangeRateHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
			return
		}

		// Check if exchange rate exists
		var existingID int
		err = db.QueryRow("SELECT id FROM exchange_rates WHERE id = ?", id).Scan(&existingID)
		
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "Exchange rate not found"})
			return
		} else if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}

		_, err = db.Exec("DELETE FROM exchange_rates WHERE id = ?", id)
		
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete exchange rate"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "Exchange rate deleted successfully"})
	}
}

// Get exchange rate statistics for charts
func getExchangeRateStatsHandler(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		period := c.Query("period")
		
		var query string
		switch period {
		case "7d":
			query = `
				SELECT date_gregorian, price_avg
				FROM exchange_rates
				WHERE date_gregorian >= date('now', '-7 days')
				ORDER BY date_gregorian ASC
			`
		case "30d":
			query = `
				SELECT date_gregorian, price_avg
				FROM exchange_rates
				WHERE date_gregorian >= date('now', '-30 days')
				ORDER BY date_gregorian ASC
			`
		case "6mon":
			query = `
				SELECT date_gregorian, price_avg
				FROM exchange_rates
				WHERE date_gregorian >= date('now', '-6 months')
				ORDER BY date_gregorian ASC
			`
		default:
			query = `
				SELECT date_gregorian, price_avg
				FROM exchange_rates
				ORDER BY date_gregorian ASC
			`
		}

		rows, err := db.Query(query)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get exchange rate statistics"})
			return
		}
		defer rows.Close()

		type RatePoint struct {
			Date      string  `json:"date"`
			Price     float64 `json:"price"`
		}

		var stats []RatePoint
		for rows.Next() {
			var date time.Time
			var price float64
			
			if err := rows.Scan(&date, &price); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to scan rate point"})
				return
			}
			
			stats = append(stats, RatePoint{
				Date:  date.Format("2006-01-02"),
				Price: price,
			})
		}

		// Always return an array, even if empty
		if stats == nil {
			stats = []RatePoint{}
		}

		c.JSON(http.StatusOK, stats)
	}
}