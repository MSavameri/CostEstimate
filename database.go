package main

import (
	"database/sql"
	"fmt"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

func InitDB() (*sql.DB, error) {
	db, err := sql.Open("sqlite3", "purchase_data.db")
	if err != nil {
		return nil, err
	}

	// Create user tables if they don't exist
	err = createUserTables(db)
	if err != nil {
		return nil, err
	}

	return db, nil
}

func createUserTables(db *sql.DB) error {
	queries := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			email TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			role TEXT DEFAULT 'user',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS estimation_lists (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			name TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (user_id) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS estimation_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			list_id INTEGER NOT NULL,
			product_code INTEGER NOT NULL,
			quantity DECIMAL(15,4) DEFAULT 1,
			unit_price DECIMAL(15,2),
			notes TEXT,
			FOREIGN KEY (list_id) REFERENCES estimation_lists(id),
			FOREIGN KEY (product_code) REFERENCES parts(product_code)
		)`,
	}

	for _, query := range queries {
		_, err := db.Exec(query)
		if err != nil {
			return err
		}
	}

	// Create default admin user if it doesn't exist
	err := createDefaultAdminUser(db)
	if err != nil {
		return err
	}

	log.Println("Database tables initialized successfully")
	return nil
}

func createDefaultAdminUser(db *sql.DB) error {
	// Check if admin user already exists
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM users WHERE username = 'admin'").Scan(&count)
	if err != nil {
		return err
	}

	if count > 0 {
		log.Println("Default admin user already exists")
		return nil
	}

	// Hash the default password "admin"
	hashedPassword, err := hashPassword("admin")
	if err != nil {
		return fmt.Errorf("failed to hash admin password: %v", err)
	}

	// Create admin user
	_, err = db.Exec(
		"INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)",
		"admin",
		"admin@costestimate.local",
		hashedPassword,
		"admin",
	)
	if err != nil {
		return fmt.Errorf("failed to create admin user: %v", err)
	}

	log.Println("Default admin user created: username='admin', password='admin'")
	return nil
}