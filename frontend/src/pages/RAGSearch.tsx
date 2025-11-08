import React, { useState, useEffect } from 'react';
import { Search, Brain, BarChart3, Settings, Loader2, Database } from 'lucide-react';

interface RAGSearchResult {
  product_code: number;
  product_name: string;
  score: number;
  part: {
    id: number;
    product_id: number;
    product_code: number;
    product_name: string;
  };
}

interface RAGSearchResponse {
  query: string;
  results: RAGSearchResult[];
  total: number;
  model: string;
  took: string;
}

interface EmbeddingStats {
  total_parts: number;
  total_embeddings: number;
  memory_cached: number;
  ollama_model: string;
  ollama_url: string;
  coverage_percentage: number;
}

const RAGSearch: React.FC = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RAGSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [topK, setTopK] = useState(10);
  const [threshold, setThreshold] = useState(0.5);
  const [model, setModel] = useState('');
  const [stats, setStats] = useState<EmbeddingStats | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [creatingEmbeddings, setCreatingEmbeddings] = useState(false);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      // Try Go vectors stats first, then fallback to SQLite
      let response = await fetch('/api/go-vectors/stats');
      
      if (!response.ok) {
        response = await fetch('/api/embeddings/stats');
      }
      
      if (response.ok) {
        const data = await response.json();
        setStats(data);
        setModel(data.ollama_model || data.model || '');
      }
    } catch (error) {
      console.error('Failed to fetch embedding stats:', error);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    // Check if embeddings are available
    if (!model) {
      alert('No embeddings available. Please create embeddings first in Admin Panel > Embedding Management.');
      return;
    }

    setLoading(true);
    try {
      // Use Go vectors if available, then fallback to SQLite
      let endpoint = '/api/rag/search';
      try {
        await fetch('/api/go-vectors/stats');
        endpoint = '/api/rag/search-go';
      } catch (error) {
        // Fallback to SQLite
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          top_k: topK,
          threshold,
          model, // Use the model from database stats
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setResults(data);
      } else {
        const error = await response.json();
        alert('Search failed: ' + error.error);
      }
    } catch (error) {
      console.error('Search failed:', error);
      alert('Search failed. Please check if embeddings are created.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEmbeddings = async () => {
    if (!confirm('This will generate embeddings for all parts. This may take a long time. Continue?')) {
      return;
    }

    setCreatingEmbeddings(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/embeddings/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        alert('Embeddings created successfully!');
        fetchStats();
      } else {
        const error = await response.json();
        alert('Failed to create embeddings: ' + error.error);
      }
    } catch (error) {
      console.error('Failed to create embeddings:', error);
      alert('Failed to create embeddings. Please check your permissions.');
    } finally {
      setCreatingEmbeddings(false);
    }
  };

  const formatScore = (score: number) => {
    return (score * 100).toFixed(1) + '%';
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Brain className="w-8 h-8 text-blue-600" />
            RAG Search
          </h1>
          <p className="text-gray-600 mt-2">Search parts using AI-powered semantic similarity</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowStats(!showStats)}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            {showStats ? 'Hide' : 'Show'} Stats
          </button>
          <button
            onClick={handleCreateEmbeddings}
            disabled={creatingEmbeddings}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            {creatingEmbeddings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4" />
            )}
            {creatingEmbeddings ? 'Creating...' : 'Create Embeddings'}
          </button>
        </div>
      </div>

      {/* Stats Section */}
      {showStats && stats && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-8">
          <h3 className="text-lg font-semibold text-blue-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Embedding Statistics
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white p-3 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{stats.total_parts}</div>
              <div className="text-sm text-gray-600">Total Parts</div>
            </div>
            <div className="bg-white p-3 rounded-lg">
              <div className="text-2xl font-bold text-green-600">{stats.total_embeddings}</div>
              <div className="text-sm text-gray-600">Embeddings</div>
            </div>
            <div className="bg-white p-3 rounded-lg">
              <div className="text-2xl font-bold text-purple-600">{stats.memory_cached}</div>
              <div className="text-sm text-gray-600">Cached</div>
            </div>
            <div className="bg-white p-3 rounded-lg">
              <div className="text-2xl font-bold text-orange-600">{stats.coverage_percentage.toFixed(1)}%</div>
              <div className="text-sm text-gray-600">Coverage</div>
            </div>
            <div className="bg-white p-3 rounded-lg">
              <div className="text-sm font-medium text-gray-800 truncate">{stats.ollama_model}</div>
              <div className="text-sm text-gray-600">Model</div>
            </div>
            <div className="bg-white p-3 rounded-lg">
              <div className="text-sm font-medium text-gray-800 truncate">{stats.ollama_url}</div>
              <div className="text-sm text-gray-600">Ollama URL</div>
            </div>
          </div>
        </div>
      )}

      {/* Search Form */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="flex gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search for parts using natural language..."
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  disabled={loading}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Search className="w-5 h-5" />
              )}
              Search
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Top Results
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={topK}
                onChange={(e) => setTopK(parseInt(e.target.value) || 10)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Similarity Threshold
              </label>
              <input
                type="number"
                min="0"
                max="1"
                step="0.1"
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value) || 0.5)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Database Model
              </label>
              <div className="text-sm font-medium text-gray-800 truncate bg-gray-50 px-3 py-2 border border-gray-200 rounded-lg">
                {model || 'No embeddings created yet'}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Model used to build embeddings
              </p>
            </div>
          </div>
        </form>
      </div>

      {/* Results */}
      {results && results.results && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Search Results</h2>
                <p className="text-gray-600 mt-1">
                  Found {results.total || 0} results for "{results.query}" 
                  {results.model && ` using ${results.model}`} 
                  {results.took && ` in ${results.took}`}
                </p>
              </div>
            </div>
          </div>
          
          {results.results.length > 0 ? (
            <div className="divide-y divide-gray-200">
              {results.results.map((result, index) => (
                <div key={index} className="p-6 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-sm font-medium text-gray-500">
                          #{result.product_code}
                        </span>
                        <h3 className="text-lg font-medium text-gray-900">
                          {result.product_name}
                        </h3>
                      </div>
                      <div className="text-sm text-gray-600">
                        Product ID: {result.part?.product_id}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-medium">
                        {formatScore(result.score)}
                      </div>
                      <div className="text-xs text-gray-500">
                        Similarity Score
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-12 text-center">
              <div className="text-gray-400 mb-2">
                <Search className="w-12 h-12 mx-auto" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-1">No results found</h3>
              <p className="text-gray-600">
                Try adjusting your search query or lowering the similarity threshold.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default RAGSearch;