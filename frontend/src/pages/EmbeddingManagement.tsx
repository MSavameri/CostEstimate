import React, { useState, useEffect } from 'react';
import { Brain, Database, Settings, Play, RefreshCw, Trash2, BarChart3, Server, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';

interface EmbeddingStats {
  total_parts: number;
  total_embeddings: number;
  memory_cached: number;
  ollama_model: string;
  ollama_url: string;
  coverage_percentage: number;
}

interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  modified_at: string;
}

interface EmbeddingProgress {
  current: number;
  total: number;
  current_part: string;
  status: string;
}

const EmbeddingManagement: React.FC = () => {
  const [stats, setStats] = useState<EmbeddingStats | null>(null);
  const [availableModels, setAvailableModels] = useState<OllamaModel[]>([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'connected' | 'error'>('unknown');
  const [progress, setProgress] = useState<EmbeddingProgress | null>(null);

  useEffect(() => {
    fetchStats();
    fetchAvailableModels();
  }, []);

  const fetchStats = async () => {
    try {
      // Try Go vectors stats first, then fallback to SQLite
      let response = await fetch('/api/go-vectors/stats');
      let backend = 'go_vectors';
      
      if (!response.ok) {
        response = await fetch('/api/embeddings/stats');
        backend = 'sqlite';
      }
      
      if (response.ok) {
        const data = await response.json();
        setStats(data);
        setOllamaUrl(data.ollama_url || 'http://localhost:11434');
        setSelectedModel(data.ollama_model || data.model || '');
      }
    } catch (error) {
      console.error('Failed to fetch embedding stats:', error);
    }
  };

  const fetchAvailableModels = async () => {
    console.log('Fetching available models...');
    try {
      const response = await fetch('/api/admin/ollama/models', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });
      console.log('Models response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Available models:', data.models);
        setAvailableModels(data.models || []);
        
        // Log the count and names for debugging
        console.log(`Found ${data.models?.length || 0} models:`, data.models?.map((m: any) => m.name).join(', '));
      } else {
        const error = await response.json();
        console.error('Failed to fetch models:', error);
        // Show user-friendly error message
        if (error.error && error.error.includes('not running')) {
          alert('Ollama is not running. Please start it with "ollama serve"');
        } else if (error.error && error.error.includes('Cannot connect')) {
          alert('Cannot connect to Ollama. Please check if Ollama is installed and running');
        } else {
          alert(`Failed to fetch models: ${error.error || 'Unknown error'}`);
        }
      }
    } catch (error) {
      console.error('Failed to fetch available models:', error);
      alert('Network error when fetching models. Please check your connection');
    }
  };

  const testOllamaConnection = async () => {
    setTestingConnection(true);
    try {
      console.log('Testing Ollama connection to:', ollamaUrl);
      
      const requestBody = JSON.stringify({ url: ollamaUrl });
      console.log('Request body:', requestBody);
      
      const response = await fetch('/api/admin/ollama/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: requestBody,
      });

      console.log('Response status:', response.status);
      console.log('Response ok:', response.ok);
      
      if (response.ok) {
        const result = await response.json();
        console.log('Response data:', result);
        setConnectionStatus('connected');
        await fetchAvailableModels();
      } else {
        const error = await response.json();
        console.error('Error response:', error);
        setConnectionStatus('error');
      }
    } catch (error) {
      console.error('Connection test failed:', error);
      setConnectionStatus('error');
    } finally {
      setTestingConnection(false);
    }
  };

  const createEmbeddings = async () => {
    if (!selectedModel) {
      alert('Please select a model first');
      return;
    }

    const confirmMessage = `This will create embeddings using "${selectedModel}" with optimized batch processing. This may take some time. Continue?`;

    if (!confirm(confirmMessage)) {
      return;
    }

    setCreating(true);
    setProgress({ current: 0, total: 0, current_part: '', status: 'Initializing...' });

    try {
      const token = localStorage.getItem('token');
      
      const response = await fetch('/api/admin/go-vectors/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          model: selectedModel,
          ollama_url: ollamaUrl,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        alert('Embeddings created successfully using optimized Go vectors!');
        await fetchStats();
      } else {
        const error = await response.json();
        alert('Failed to create embeddings: ' + error.error);
      }
    } catch (error) {
      console.error('Failed to create embeddings:', error);
      alert('Failed to create embeddings. Please check your permissions and configuration.');
    } finally {
      setCreating(false);
      setProgress(null);
    }
  };

  const deleteEmbeddings = async () => {
    const confirmMessage = `This will delete all embeddings. This action cannot be undone. Continue?`;

    if (!confirm(confirmMessage)) {
      return;
    }

    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      const response = await fetch('/api/admin/go-vectors/delete', {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        alert('Embeddings deleted successfully!');
        await fetchStats();
      } else {
        const error = await response.json();
        alert('Failed to delete embeddings: ' + error.error);
      }
    } catch (error) {
      console.error('Failed to delete embeddings:', error);
      alert('Failed to delete embeddings.');
    } finally {
      setLoading(false);
    }
  };

  const pullModel = async (modelName: string) => {
    if (!confirm(`This will download model "${modelName}". This may take a while and require significant disk space. Continue?`)) {
      return;
    }

    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/ollama/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ model: modelName }),
      });

      if (response.ok) {
        alert(`Model "${modelName}" pull initiated! Please wait for download to complete, then refresh the model list.`);
        // Don't immediately refresh models as they might still be downloading
        // User can manually refresh when download is complete
      } else {
        const error = await response.json();
        alert('Failed to pull model: ' + error.error);
      }
    } catch (error) {
      console.error('Failed to pull model:', error);
      alert('Failed to pull model.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Settings className="w-8 h-8 text-purple-600" />
            Embedding Management
          </h1>
          <p className="text-gray-600 mt-2">Manage AI embeddings and configure search models</p>
        </div>
      </div>

      {/* Statistics */}
      {stats && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Current Statistics
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-blue-50 p-3 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{stats.total_parts}</div>
              <div className="text-sm text-gray-600">Total Parts</div>
            </div>
            <div className="bg-green-50 p-3 rounded-lg">
              <div className="text-2xl font-bold text-green-600">{stats.total_embeddings}</div>
              <div className="text-sm text-gray-600">Embeddings</div>
            </div>
            <div className="bg-purple-50 p-3 rounded-lg">
              <div className="text-2xl font-bold text-purple-600">{stats.memory_cached}</div>
              <div className="text-sm text-gray-600">Cached</div>
            </div>
            <div className="bg-orange-50 p-3 rounded-lg">
              <div className="text-2xl font-bold text-orange-600">{stats.coverage_percentage.toFixed(1)}%</div>
              <div className="text-sm text-gray-600">Coverage</div>
            </div>
            <div className="bg-gray-50 p-3 rounded-lg">
              <div className="text-sm font-medium text-gray-800 truncate">{stats.ollama_model}</div>
              <div className="text-sm text-gray-600">Current Model</div>
            </div>
            <div className="bg-gray-50 p-3 rounded-lg">
              <div className="text-sm font-medium text-gray-800 truncate">{stats.ollama_url}</div>
              <div className="text-sm text-gray-600">Ollama URL</div>
            </div>
          </div>
        </div>
      )}

      {/* Ollama Configuration */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
        <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Server className="w-5 h-5" />
          Ollama Configuration
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Ollama URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                placeholder="http://localhost:11434"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
              <button
                onClick={testOllamaConnection}
                disabled={testingConnection}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {testingConnection ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Test
              </button>
            </div>
            {connectionStatus === 'connected' && (
              <div className="mt-2 flex items-center gap-2 text-green-600">
                <CheckCircle className="w-4 h-4" />
                <span className="text-sm">Connected successfully</span>
              </div>
            )}
            {connectionStatus === 'error' && (
              <div className="mt-2 flex items-center gap-2 text-red-600">
                <AlertCircle className="w-4 h-4" />
                <span className="text-sm">Connection failed</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Model Selection */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <Brain className="w-5 h-5" />
            Model Selection
          </h2>
          <button
            onClick={() => {
              console.log('Header refresh button clicked, fetching models...');
              fetchAvailableModels();
            }}
            disabled={loading}
            className="px-3 py-1 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-1"
            title="Refresh model list"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh Models</span>
          </button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Model for Embeddings
              <span className="ml-2 text-xs text-gray-500">({availableModels.length} models available)</span>
            </label>
            <div className="flex gap-2">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              >
                <option value="">Select a model...</option>
                {availableModels.map((model) => (
                  <option key={model.name} value={model.name}>
                    {model.name} ({(model.size / 1024 / 1024 / 1024).toFixed(1)}GB)
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  console.log('Refresh button clicked, fetching models...');
                  fetchAvailableModels();
                }}
                disabled={loading}
                className="px-3 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 flex items-center gap-1"
                title="Refresh model list"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="text-sm">Refresh</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Available Models
              <span className="ml-2 text-xs text-gray-500">({availableModels.length} models)</span>
            </label>
            <div className="flex gap-2">
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    console.log('Model selected for management:', e.target.value);
                    // This could be used for model management actions
                    pullModel(e.target.value);
                  }
                }}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                disabled={loading}
              >
                <option value="">Select a model to manage...</option>
                {availableModels.map((model) => (
                  <option key={model.name} value={model.name}>
                    {model.name} ({(model.size / 1024 / 1024 / 1024).toFixed(1)}GB)
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  const select = document.querySelector('select:not([disabled])') as HTMLSelectElement;
                  if (select?.value && select.value !== "") {
                    console.log('Manage button clicked, value:', select.value);
                    pullModel(select.value);
                    // Reset select to placeholder
                    select.value = "";
                  }
                }}
                disabled={loading}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                Pull
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Use this dropdown to pull additional models. Click refresh to update the list after pulling new models.
            </p>
          </div>
        </div>
      </div>

      {/* Progress */}
      {progress && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Creating Embeddings</h3>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span>Status: {progress.status}</span>
              <span>{progress.current} / {progress.total}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-purple-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }}
              />
            </div>
            {progress.current_part && (
              <div className="text-sm text-gray-600 truncate">
                Processing: {progress.current_part}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Database className="w-5 h-5" />
          Actions
        </h2>
        
        <div className="flex flex-wrap gap-4">
          <button
            onClick={createEmbeddings}
            disabled={creating || !selectedModel}
            className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Play className="w-5 h-5" />
            )}
            {creating ? 'Creating...' : 'Create Embeddings'}
          </button>

          <button
            onClick={deleteEmbeddings}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Trash2 className="w-5 h-5" />
            )}
            Delete All Embeddings
          </button>

          <button
            onClick={fetchStats}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className="w-5 h-5" />
            Refresh Stats
          </button>
        </div>

        <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
            <div className="text-sm text-yellow-800">
              <p className="font-semibold mb-1">Important Notes:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Creating embeddings uses optimized batch processing for better performance</li>
                <li>Ensure you have enough disk space for the selected model</li>
                <li>Ollama service must be running on the specified URL</li>
                <li>Embedding creation requires admin privileges</li>
                <li>Vector index is automatically saved to file for persistence</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmbeddingManagement;