import sqlite3
import torch
import faiss
import numpy as np
from transformers import AutoTokenizer, AutoModel
from train_faiss import train_faiss_index, mean_pooling


def fetch_all_product_names(cursor):
    """Fetch all product names with their IDs"""
    cursor.execute("""
    SELECT id, product_name 
    FROM parts 
    WHERE product_name IS NOT NULL AND product_name != ''
    limit 1000
    """)
    return cursor.fetchall()

def embed_and_index(tokenizer, model, cursor, index_gpu):
    """Embed all product names and add them to the FAISS index with IDs"""
    
    # Fetch all product names
    print("\n=== Fetching all product names ===")
    product_data = fetch_all_product_names(cursor)
    print(f"Fetched {len(product_data)} product names")
    
    # Process in batches
    batch_size = 32
    all_ids = []
    all_embeddings = []
    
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
        index_gpu.add_with_ids(batch_embeddings_np, np.array(batch_ids, dtype=np.int64))
        
        all_ids.extend(batch_ids)
        all_embeddings.append(batch_embeddings_np)
        
        print(f"Processed batch {i//batch_size + 1}/{(len(product_data)-1)//batch_size + 1} - Added {len(batch_ids)} embeddings")
    
    # Save the populated index
    print("\n=== Saving populated index ===")
    if hasattr(index_gpu, 'index'):  # If it's a GPU index
        populated_index_cpu = faiss.index_gpu_to_cpu(index_gpu)
        faiss.write_index(populated_index_cpu, 'populated_faiss_index.index')
    else:
        faiss.write_index(index_gpu, 'populated_faiss_index.index')
    
    print(f"Populated index saved to 'populated_faiss_index.index'")
    print(f"Total embeddings added: {len(all_ids)}")
    
    return index_gpu

def main():
    # Load model and tokenizer
    print("Loading heydari embedding model...")
    tokenizer = AutoTokenizer.from_pretrained('heydariAI/persian-embeddings')
    model = AutoModel.from_pretrained('heydariAI/persian-embeddings')
    
    # Connect to database
    conn = sqlite3.connect('purchase_data.db')
    cursor = conn.cursor()
    
    try:
        # First train the index
        print("\n=== TRAINING PHASE ===")
        index_gpu = train_faiss_index(tokenizer, model, cursor, sample_size=100,nlist = 10)
        
        # Then embed all products
        print("\n=== EMBEDDING PHASE ===")
        index_gpu = embed_and_index(tokenizer, model, cursor, index_gpu)
        
    finally:
        conn.close()

if __name__ == '__main__':
    main()