import sqlite3
import torch
import faiss
import numpy as np
import random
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

def train_faiss_index(tokenizer, model, cursor, sample_size=1000, d=1024, nlist=100):
    """Train FAISS index with random product names and return the GPU index"""
    print("\n=== Creating FAISS index ===")
    
    # Create the IVF index (Inverted File Index) for inner product (cosine similarity)
    quantizer = faiss.IndexFlatIP(d)
    index = faiss.IndexIVFFlat(quantizer, d, nlist, faiss.METRIC_INNER_PRODUCT)
    
    # Move FAISS index to GPU if available
    if faiss.get_num_gpus() > 0:
        gpu_res = faiss.StandardGpuResources()
        index_gpu = faiss.index_cpu_to_gpu(gpu_res, 0, index)
        print(f"Created FAISS index with {nlist} clusters on GPU")
    else:
        index_gpu = index
        print(f"Created FAISS index with {nlist} clusters on CPU")
    
    # Fetch random training data
    print("\n=== Fetching random training data ===")
    train_data = fetch_random_train_data(cursor, sample_size)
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
        
        print(f"Processed batch {i//batch_size + 1}/{(len(train_data)-1)//batch_size + 1}")
    
    # Concatenate all embeddings
    train_embeddings = np.vstack(all_embeddings)
    print(f"Generated {train_embeddings.shape[0]} embeddings of dimension {train_embeddings.shape[1]}")
    
    # Train the index
    print("\n=== Training index ===")
    index_gpu.train(train_embeddings)
    print("Index training completed")
    
    return index_gpu