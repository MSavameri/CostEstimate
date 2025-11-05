import torch
import faiss
import numpy as np
import sqlite3
import time
from transformers import AutoTokenizer, AutoModel

# Mean Pooling - Take attention mask into account for correct averaging
def mean_pooling(model_output, attention_mask):
    token_embeddings = model_output[0]  # First element of model_output contains all token embeddings
    input_mask_expanded = attention_mask.unsqueeze(-1).expand(token_embeddings.size()).float()
    res = torch.sum(token_embeddings * input_mask_expanded, 1) / torch.clamp(input_mask_expanded.sum(1), min=1e-9)
    res = res / torch.norm(res, dim=1)[:, None]
    return res

def retrieve_similar_products(query_text, k=5, index_path='populated_faiss_index.index'):
    """
    Retrieve similar products for a given query text
    
    Args:
        query_text (str): The query text to search for
        k (int): Number of nearest neighbors to return
        index_path (str): Path to the populated FAISS index
    
    Returns:
        tuple: (distances, product_ids, product_names)
    """
    
    # Load model and tokenizer
    tokenizer = AutoTokenizer.from_pretrained('heydariAI/persian-embeddings')
    model = AutoModel.from_pretrained('heydariAI/persian-embeddings')
    
    # Load the populated index
    index_cpu = faiss.read_index(index_path)
    
    # Move to GPU if available
    if faiss.get_num_gpus() > 0:
        gpu_res = faiss.StandardGpuResources()
        index = faiss.index_cpu_to_gpu(gpu_res, 0, index_cpu)
    else:
        index = index_cpu
    
    # Embed the query text
    print(f"\n=== Embedding query: '{query_text}' ===")
    encoded_input = tokenizer([query_text], padding=True, truncation=True, return_tensors='pt')
    
    with torch.no_grad():
        model_output = model(**encoded_input)
        query_embedding = mean_pooling(model_output, encoded_input['attention_mask'])
        query_embedding_np = query_embedding.detach().cpu().numpy()
    
    print(f"Query embedding norm: {np.linalg.norm(query_embedding_np)}")
    
    # Perform search
    start = time.time()
    D, I = index.search(query_embedding_np, k)
    end = time.time()
    
    print(f"Search time: {end - start:.4f} seconds")
    
    # Get product names from database
    conn = sqlite3.connect('purchase_data.db')
    cursor = conn.cursor()
    
    product_names = []
    for product_id in I[0]:
        cursor.execute("SELECT product_name FROM parts WHERE id = ?", (int(product_id),))
        result = cursor.fetchone()
        product_names.append(result[0] if result else "Unknown")
    
    conn.close()
    
    return D[0], I[0], product_names

def main():
    # Example usage
    query = input("Enter product name to search for: ").strip()
    
    if not query:
        query = "او رینگ"  # Default query
    
    k = int(input("Enter number of results to return (default 5): ") or 5)
    
    print(f"\nSearching for: '{query}'")
    print(f"Returning top {k} results\n")
    
    try:
        distances, product_ids, product_names = retrieve_similar_products(query, k)
        
        print("=== SEARCH RESULTS ===")
        for i, (distance, product_id, product_name) in enumerate(zip(distances, product_ids, product_names)):
            print(f"\nResult {i+1}:")
            print(f"  Product ID: {product_id}")
            print(f"  Product Name: {product_name}")
            print(f"  Similarity Score: {distance:.4f}")
            
    except Exception as e:
        print(f"Error during retrieval: {e}")
        print("Make sure you have:")
        print("1. Run train_faiss.py first to create the trained index")
        print("2. Run embed_faiss.py to populate the index with embeddings")
        print("3. The populated_faiss_index.index file exists")

if __name__ == '__main__':
    main()