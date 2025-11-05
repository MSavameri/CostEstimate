import sqlite3
import torch
import faiss
import numpy as np
from transformers import AutoTokenizer, AutoModel

# Mean Pooling - Take attention mask into account for correct averaging
def mean_pooling(model_output, attention_mask):
    token_embeddings = model_output[0]  # First element of model_output contains all token embeddings
    input_mask_expanded = attention_mask.unsqueeze(-1).expand(token_embeddings.size()).float()
    res = torch.sum(token_embeddings * input_mask_expanded, 1) / torch.clamp(input_mask_expanded.sum(1), min=1e-9)
    res = res / torch.norm(res, dim=1)[:, None]
    return res

def fetch_random_train_data(cursor, sample_size):
    """Fetch random product names for training the index"""
    cursor.execute("""
    SELECT product_name 
    FROM parts 
    WHERE product_name IS NOT NULL AND product_name != ''
    ORDER BY RANDOM() 
    LIMIT ?
    """, (sample_size,))
    return [row[0] for row in cursor.fetchall()]

def fetch_all_product_names(cursor):
    """Fetch all product names with their IDs"""
    cursor.execute("""
    SELECT id, product_name 
    FROM parts 
    WHERE product_name IS NOT NULL AND product_name != ''
    """)
    return cursor.fetchall()

def main():
    # Load model and tokenizer
    print("Loading heydari embedding model...")
    tokenizer = AutoTokenizer.from_pretrained('heydariAI/persian-embeddings')
    model = AutoModel.from_pretrained('heydariAI/persian-embeddings')
    
    # Connect to database
    conn = sqlite3.connect('purchase_data.db')
    cursor = conn.cursor()
    
    try:
        # === TRAINING PHASE ===
        print("\n=== TRAINING PHASE ===")
        
        # Create the IVF index (Inverted File Index) for inner product (cosine similarity)
        d = 1024  # heydari embedding dimension
        nlist = 100
        quantizer = faiss.IndexFlatIP(d)
        index = faiss.IndexIVFFlat(quantizer, d, nlist, faiss.METRIC_INNER_PRODUCT)
        print(f"Created FAISS index with {nlist} clusters")
        
        # Fetch random training data
        print("\n=== Fetching random training data ===")
        train_data = fetch_random_train_data(cursor, 1000)
        print(f"Fetched {len(train_data)} random product names for training")
        
        # Generate embeddings for training
        print("\n=== Generating embeddings for training ===")
        batch_size = 32
        all_embeddings = []
        
        for i in range(0, len(train_data), batch_size):
            batch = train_data[i:i + batch_size]
            
            # Tokenize and encode
            encoded_input = tokenizer(batch, padding=True, truncation=True, return_tensors='pt')
            
            with torch.no_grad():
                model_output = model(**encoded_input)
                batch_embeddings = mean_pooling(model_output, encoded_input['attention_mask'])
                all_embeddings.append(batch_embeddings.detach().cpu().numpy())
            
            print(f"Processed training batch {i//batch_size + 1}/{(len(train_data)-1)//batch_size + 1}")
        
        # Concatenate all embeddings
        train_embeddings = np.vstack(all_embeddings)
        print(f"Generated {train_embeddings.shape[0]} embeddings of dimension {train_embeddings.shape[1]}")
        
        # Train the index
        print("\n=== Training index ===")
        index.train(train_embeddings)
        print("Index training completed")
        
        # === EMBEDDING PHASE ===
        print("\n=== EMBEDDING PHASE ===")
        
        # Fetch all product names
        print("\n=== Fetching all product names ===")
        product_data = fetch_all_product_names(cursor)
        print(f"Fetched {len(product_data)} product names")
        
        # Process in batches
        batch_size = 32
        all_ids = []
        
        for i in range(0, len(product_data), batch_size):
            batch_data = product_data[i:i + batch_size]
            batch_ids = [row[0] for row in batch_data]
            batch_texts = [row[1] for row in batch_data]
            
            # Tokenize and encode
            encoded_input = tokenizer(batch_texts, padding=True, truncation=True, return_tensors='pt')
            
            with torch.no_grad():
                model_output = model(**encoded_input)
                batch_embeddings = mean_pooling(model_output, encoded_input['attention_mask'])
                batch_embeddings_np = batch_embeddings.detach().cpu().numpy()
            
            # Add to index with IDs
            index.add_with_ids(batch_embeddings_np, np.array(batch_ids, dtype=np.int64))
            
            all_ids.extend(batch_ids)
            
            print(f"Processed embedding batch {i//batch_size + 1}/{(len(product_data)-1)//batch_size + 1} - Added {len(batch_ids)} embeddings")
        
        # Save the populated index
        print("\n=== Saving populated index ===")
        faiss.write_index(index, 'populated_faiss_index.index')
        
        print(f"Populated index saved to 'populated_faiss_index.index'")
        print(f"Total embeddings added: {len(all_ids)}")
        
    finally:
        conn.close()

if __name__ == '__main__':
    main()