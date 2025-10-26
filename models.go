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
	MescCode    int    `json:"mesc_code"`
	Description string `json:"description"`
	Level       int    `json:"level"`
}

// PartHierarchy model
type PartHierarchy struct {
	ChildMesc  int `json:"child_mesc"`
	ParentMesc int `json:"parent_mesc"`
	LevelGap   int `json:"level_gap"`
}

// InventoryTransaction model
type InventoryTransaction struct {
	TransactionID                      int             `json:"transaction_id"`
	MescCode                          int             `json:"mesc_code"`
	InventoryVoucherSpecificationID   null.String     `json:"inventory_voucher_specification_id"`
	InventoryVoucherID                null.String     `json:"inventory_voucher_id"`
	InventoryVoucherItemID            null.String     `json:"inventory_voucher_item_id"`
	DocName                           null.String     `json:"doc_name"`
	DocNo                             null.String     `json:"doc_no"`
	IssueDate                         null.Time       `json:"issue_date"`
	IssueDateShamsi                   null.String     `json:"issue_date_shamsi"`
	UnitOfMeasurement                 null.String     `json:"unit_of_measurement"`
	WarehouseName                     null.String     `json:"warehouse_name"`
	TechnicalSpecification            null.String     `json:"technical_specification"`
	Quantity                          null.Float      `json:"quantity"`
	FeeType                           null.String     `json:"fee_type"`
	NetFee                           null.Float      `json:"net_fee"`
	NetPrice                         null.Float      `json:"net_price"`
	Counterpart                       null.String     `json:"counterpart"`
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
	ID        int     `json:"id"`
	ListID    int     `json:"list_id"`
	MescCode  int     `json:"mesc_code"`
	Quantity  float64 `json:"quantity"`
	UnitPrice float64 `json:"unit_price"`
	Notes     string  `json:"notes"`
}

// EstimationResult model
type EstimationResult struct {
	TotalCostIRR  float64                 `json:"total_cost_irr"`
	TotalCostUSD  float64                 `json:"total_cost_usd"`
	Items         []EstimationItemResult `json:"items"`
	Currency      string                 `json:"currency"`
	ExchangeRate  float64                `json:"exchange_rate"`
	CalculatedAt  time.Time              `json:"calculated_at"`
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