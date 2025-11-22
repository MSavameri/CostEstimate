import React, { useState, useEffect } from 'react';
import { Search, Brain, BarChart3, Loader2 } from 'lucide-react';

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

interface PriceHistory {
  product_code: string;
  product_name: string;
  history: {
    date: string;
    purchase_date_shamsi: string;
    date_shamsi: string;
    price: number;
    quantity: number;
    transaction_type: string;
    exchange_rate: number;
  }[];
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
  const [showPriceHistory, setShowPriceHistory] = useState(false);
  const [priceHistory, setPriceHistory] = useState<PriceHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedPartForHistory, setSelectedPartForHistory] = useState<RAGSearchResult | null>(null);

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

  const formatScore = (score: number) => {
    return (score * 100).toFixed(1) + '%';
  };

  const loadPriceHistory = async (result: RAGSearchResult) => {
    setSelectedPartForHistory(result)
    setHistoryLoading(true)
    try {
      const response = await fetch(`/api/parts/${result.product_code}/price-history`);
      if (response.ok) {
        const data = await response.json();
        setPriceHistory(data);
        setShowPriceHistory(true);
      } else {
        console.error('Failed to load price history');
        setPriceHistory(null);
      }
    } catch (error) {
      console.error('Failed to load price history:', error);
      setPriceHistory(null);
    } finally {
      setHistoryLoading(false);
    }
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
                      <button
                        onClick={() => loadPriceHistory(result)}
                        className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                        title="Show price history"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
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

      {/* Price History Modal */}
      {showPriceHistory && selectedPartForHistory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-lg shadow-xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Price History</h2>
                <p className="text-gray-600 mt-1">
                  {selectedPartForHistory.product_code} - {selectedPartForHistory.product_name}
                </p>
              </div>
              <button
                onClick={() => setShowPriceHistory(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                title="Close"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            {/* Modal Body */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
              {historyLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                    <div className="text-sm text-gray-500 mt-2">Loading price history...</div>
                  </div>
                </div>
              ) : priceHistory && priceHistory.history && priceHistory.history.length > 0 ? (
                <div className="space-y-4">
                  {/* Recent Transactions */}
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 mb-3">Recent Transactions</h3>
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {priceHistory.history.slice(0, 10).map((transaction, index) => (
                        <div key={index} className="border border-gray-200 rounded p-3">
                          <div className="flex justify-between text-sm">
                            <div className="text-left">
                              <div className="font-medium text-gray-900">
                                {transaction.purchase_date_shamsi || transaction.date_shamsi}
                              </div>
                              {transaction.purchase_date_shamsi && transaction.purchase_date_shamsi !== transaction.date_shamsi && (
                                <div className="text-xs text-gray-500">
                                  Request: {transaction.date_shamsi}
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-green-600 font-medium">
                                {transaction.price.toLocaleString()} IRR
                              </div>
                              <div className="text-blue-600 text-xs">
                                ${(transaction.price / transaction.exchange_rate).toFixed(2)} USD
                              </div>
                            </div>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            Qty: {transaction.quantity} • {transaction.transaction_type}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  {/* Export Button */}
                  <div className="flex justify-center pt-4">
                    <button
                      onClick={() => {
                        const headers = ['Date', 'Purchase Date', 'Request Date', 'Price (IRR)', 'Price (USD)', 'Quantity', 'Transaction Type', 'Exchange Rate']
                        const csvData = priceHistory.history.map(item => [
                          new Date(item.date).toLocaleDateString('en-US'),
                          item.purchase_date_shamsi || '',
                          item.date_shamsi,
                          item.price,
                          (item.price / item.exchange_rate).toFixed(2),
                          item.quantity,
                          item.transaction_type,
                          item.exchange_rate
                        ])
                        
                        const escapeCSV = (value: any) => {
                          if (value === null || value === undefined) return ''
                          const stringValue = String(value)
                          if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
                            return '"' + stringValue.replace(/"/g, '""') + '"'
                          }
                          return stringValue
                        }
                        
                        const csvContent = [
                          headers.map(escapeCSV).join(','),
                          ...csvData.map(row => row.map(escapeCSV).join(','))
                        ].join('\n')
                        
                        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
                        const link = document.createElement('a')
                        const url = URL.createObjectURL(blob)
                        link.setAttribute('href', url)
                        link.setAttribute('download', `price_history_${selectedPartForHistory.product_code}.csv`)
                        link.style.visibility = 'hidden'
                        document.body.appendChild(link)
                        link.click()
                        document.body.removeChild(link)
                      }}
                      className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    >
                      <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Export CSV
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center text-gray-500">
                    <div className="text-sm font-medium mb-1">No Price Data</div>
                    <div className="text-xs">No historical price data available for this part.</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RAGSearch;