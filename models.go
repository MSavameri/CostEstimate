package main

import (
	"time"

	"gopkg.in/guregu/null.v4"
)

// User model
type User struct {
	ID           int       `json:"id"`
	Username     string    `json:"username"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	CreatedAt    time.Time `json:"created_at"`
}

// Part model
type Part struct {
	ID          int    `json:"id"`
	ProductID   int    `json:"product_id"`
	ProductCode int    `json:"product_code"`
	ProductName string `json:"product_name"`
}

// PartHierarchy model
type PartHierarchy struct {
	ChildProductCode  int `json:"child_product_code"`
	ParentProductCode int `json:"parent_product_code"`
	LevelGap          int `json:"level_gap"`
}

// InventoryTransaction model
type InventoryTransaction struct {
	RequestNumber              null.String `json:"request_number"`
	WarehouseDocumentDate      null.String `json:"warehouse_document_date"`
	UnitPrice                  null.String `json:"unit_price"`
	NetAmount                  null.String `json:"net_amount"`
	OperationalCurrencyAmount  null.String `json:"operational_currency_amount"`
	MeasurementUnit            null.String `json:"measurement_unit"`
	RequestQuantity            null.String `json:"request_quantity"`
	PurchaseDate               null.String `json:"purchase_date"`
	CurrencyType               null.String `json:"currency_type"`
	LatestRequestStatus        null.String `json:"latest_request_status"`
	PartID                     null.Int    `json:"part_id"`
	RequestDateShamsi          null.String `json:"request_date_shamsi"`
	RequestDateGregorian       null.String `json:"request_date_gregorian"`
	PurchaseDateShamsi         null.String `json:"purchase_date_shamsi"`
}

// ExchangeRate model
type ExchangeRate struct {
	ID           int       `json:"id"`
	DateShamsi   string    `json:"date_shamsi"`
	DateGregorian time.Time `json:"date_gregorian"`
	Source       string    `json:"source"`
	PriceAvg     float64   `json:"price_avg"`
}

// EstimationList model
type EstimationList struct {
	ID        int       `json:"id"`
	UserID    int       `json:"user_id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

// EstimationItem model
type EstimationItem struct {
	ID          int     `json:"id"`
	ListID      int     `json:"list_id"`
	ProductCode int     `json:"product_code"`
	Quantity    float64 `json:"quantity"`
	UnitPrice   float64 `json:"unit_price"`
	Notes       string  `json:"notes"`
}

// MLPrediction model
type MLPrediction struct {
	ModelName string  `json:"model_name"`
	PriceUSD  float64 `json:"price_usd"`
}

// EnsemblePrediction model
type EnsemblePrediction struct {
	Method      string  `json:"method"`
	PriceUSD    float64 `json:"price_usd"`
}

// ItemPrediction model
type ItemPrediction struct {
	PartCode             int                  `json:"part_code"`
	IndividualPredictions []MLPrediction       `json:"individual_predictions"`
	EnsemblePredictions  []EnsemblePrediction `json:"ensemble_predictions"`
	RecommendedPriceUSD  float64              `json:"recommended_price_usd"`
	LatestActualPriceUSD float64              `json:"latest_actual_price_usd"`
	PredictionDate       string               `json:"prediction_date"`
	DataPointsCount      int                  `json:"data_points_count"`
}

// EstimationResult model
type EstimationResult struct {
	TotalCostIRR  float64                 `json:"total_cost_irr"`
	TotalCostUSD  float64                 `json:"total_cost_usd"`
	Items         []EstimationItemResult `json:"items"`
	Currency      string                 `json:"currency"`
	ExchangeRate  float64                `json:"exchange_rate"`
	CalculatedAt  time.Time              `json:"calculated_at"`
	Predictions   []ItemPrediction       `json:"predictions,omitempty"`
}

// EstimationItemResult model
type EstimationItemResult struct {
	PartCode      int     `json:"part_code"`
	Description   string  `json:"description"`
	Quantity      float64 `json:"quantity"`
	UnitPriceIRR  float64 `json:"unit_price_irr"`
	UnitPriceUSD  float64 `json:"unit_price_usd"`
	TotalPriceIRR float64 `json:"total_price_irr"`
	TotalPriceUSD float64 `json:"total_price_usd"`
	PriceSource   string  `json:"price_source"`
}

// LoginRequest model
type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

// RegisterRequest model
type RegisterRequest struct {
	Username string `json:"username" binding:"required"`
	Email    string `json:"email" binding:"omitempty,email"`
	Password string `json:"password" binding:"required,min=6"`
}

// AuthResponse model
type AuthResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}