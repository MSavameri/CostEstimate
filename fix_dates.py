#!/usr/bin/env python3
"""
Script to fix date formats in the inventory_transactions table.
Converts MM-DD-YY format to YYYY-MM-DD format for better handling.
"""

import sqlite3
import os

def fix_date_formats():
    # Connect to the database
    db_path = 'purchase_data.db'
    
    if not os.path.exists(db_path):
        print(f"Error: Database file '{db_path}' not found")
        return
    
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    try:
        # First, let's check the current state
        print("Checking current date formats...")
        cursor.execute("SELECT issue_date FROM inventory_transactions LIMIT 5;")
        current_dates = cursor.fetchall()
        print("Current dates (first 5):", [row[0] for row in current_dates])
        
        # Count total records
        cursor.execute("SELECT COUNT(*) FROM inventory_transactions;")
        total_records = cursor.fetchone()[0]
        print(f"Total records to process: {total_records}")
        
        # Get all dates that need fixing
        cursor.execute("""
            SELECT DISTINCT issue_date 
            FROM inventory_transactions 
            WHERE issue_date LIKE '__-__-__'
            ORDER BY issue_date;
        """)
        date_formats = cursor.fetchall()
        print(f"Found {len(date_formats)} unique date formats to convert")
        
        # Convert MM-DD-YY to YYYY-MM-DD
        print("\nConverting dates from MM-DD-YY to YYYY-MM-DD format...")
        
        # Create a mapping of old to new date formats
        date_mapping = {}
        for old_date, in date_formats:
            try:
                # Parse MM-DD-YY
                month, day, year = old_date.split('-')
                # Convert 2-digit year to 4-digit year
                full_year = f"20{year}" if len(year) == 2 else year
                # Create new date in YYYY-MM-DD format
                new_date = f"{full_year}-{month}-{day}"
                date_mapping[old_date] = new_date
                print(f"  {old_date} -> {new_date}")
            except Exception as e:
                print(f"  Error parsing date '{old_date}': {e}")
        
        # Update the database
        print("\nUpdating database...")
        updated_count = 0
        
        for old_date, new_date in date_mapping.items():
            cursor.execute("""
                UPDATE inventory_transactions 
                SET issue_date = ? 
                WHERE issue_date = ?;
            """, (new_date, old_date))
            updated_count += cursor.rowcount
        
        # Commit the changes
        conn.commit()
        
        print(f"\nSuccessfully updated {updated_count} records")
        
        # Verify the changes
        print("\nVerifying changes...")
        cursor.execute("SELECT issue_date FROM inventory_transactions LIMIT 5;")
        new_dates = cursor.fetchall()
        print("New dates (first 5):", [row[0] for row in new_dates])
        
        # Check if any dates still need fixing
        cursor.execute("""
            SELECT COUNT(*) 
            FROM inventory_transactions 
            WHERE issue_date LIKE '__-__-__';
        """)
        remaining_bad_dates = cursor.fetchone()[0]
        
        if remaining_bad_dates > 0:
            print(f"\nWarning: {remaining_bad_dates} records still have old date format")
        else:
            print("\nAll dates have been successfully converted!")
        
        print("\nDate conversion completed successfully!")
        
    except Exception as e:
        print(f"Error: {e}")
        conn.rollback()
    finally:
        conn.close()

if __name__ == "__main__":
    print("=== Inventory Transactions Date Fixer ===")
    fix_date_formats()