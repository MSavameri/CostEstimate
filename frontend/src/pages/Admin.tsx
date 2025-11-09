import React, { useState, useEffect } from 'react';
import { Users, Database, Settings, BarChart3, Search, Brain, Shield, Key } from 'lucide-react';

interface User {
  id: number;
  username: string;
  email: string;
  role: string;
  created_at: string;
}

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

const Admin: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'users' | 'embeddings'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [embeddingStats, setEmbeddingStats] = useState<EmbeddingStats | null>(null);
  const [availableModels, setAvailableModels] = useState<OllamaModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // User management states
  const [activeUserTab, setActiveUserTab] = useState<'view' | 'add' | 'update'>('view');
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    role: 'user'
  });
  const [updateId, setUpdateId] = useState<string>('');
  const [updateData, setUpdateData] = useState({
    username: '',
    email: '',
    role: 'user'
  });

  // Embedding management states
  const [activeEmbeddingTab, setActiveEmbeddingTab] = useState<'overview' | 'create' | 'models'>('overview');
  const [selectedModel, setSelectedModel] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [testConnectionLoading, setTestConnectionLoading] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [creatingEmbeddings, setCreatingEmbeddings] = useState(false);
  const [pullingModel, setPullingModel] = useState<string | null>(null);

  const token = localStorage.getItem('token');

  useEffect(() => {
    if (activeSection === 'users') {
      fetchUsers();
    } else {
      fetchEmbeddingStats();
      fetchAvailableModels();
    }
  }, [activeSection]);

  // User Management Functions
  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('Access denied. Admin privileges required.');
        }
        throw new Error('Failed to fetch users');
      }
      
      const data = await response.json();
      setUsers(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add user');
      }

      setFormData({ username: '', email: '', password: '', role: 'user' });
      setActiveUserTab('view');
      fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add user');
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateId) {
      setError('Please select a user to update');
      return;
    }

    try {
      const response = await fetch(`/api/admin/users/${updateId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(updateData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update user');
      }

      setUpdateId('');
      setUpdateData({ username: '', email: '', role: 'user' });
      setActiveUserTab('view');
      fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  // Embedding Management Functions
  const fetchEmbeddingStats = async () => {
    try {
      // Try Go vectors stats first, then fallback to SQLite
      let response = await fetch('/api/go-vectors/stats');
      
      if (!response.ok) {
        response = await fetch('/api/embeddings/stats');
      }
      
      if (response.ok) {
        const data = await response.json();
        setEmbeddingStats(data);
      }
    } catch (error) {
      console.error('Failed to fetch embedding stats:', error);
    }
  };

  const fetchAvailableModels = async () => {
    try {
      const response = await fetch('/api/admin/ollama/models', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setAvailableModels(data.models || []);
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
    }
  };

  const testOllamaConnection = async () => {
    setTestConnectionLoading(true);
    setTestResult(null);
    
    try {
      const response = await fetch('/api/admin/ollama/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ ollama_url: ollamaUrl })
      });

      if (response.ok) {
        const data = await response.json();
        setTestResult(`Connected successfully! Available models: ${data.models?.length || 0}`);
      } else {
        const errorData = await response.json();
        setTestResult(`Connection failed: ${errorData.error}`);
      }
    } catch (error) {
      setTestResult(`Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setTestConnectionLoading(false);
    }
  };

  const pullOllamaModel = async (modelName: string) => {
    setPullingModel(modelName);
    
    try {
      const response = await fetch('/api/admin/ollama/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ model: modelName })
      });

      if (response.ok) {
        await fetchAvailableModels();
      }
    } catch (error) {
      console.error('Failed to pull model:', error);
    } finally {
      setPullingModel(null);
    }
  };

  const createEmbeddings = async () => {
    if (!selectedModel) {
      setError('Please select a model for embeddings');
      return;
    }

    setCreatingEmbeddings(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/go-vectors/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          model: selectedModel,
          ollama_url: ollamaUrl
        })
      });

      if (response.ok) {
        setActiveEmbeddingTab('overview');
        await fetchEmbeddingStats();
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Failed to create embeddings');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to create embeddings');
    } finally {
      setCreatingEmbeddings(false);
    }
  };

  const deleteEmbeddings = async () => {
    if (!confirm('Are you sure you want to delete all embeddings? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch('/api/admin/go-vectors/delete', {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        await fetchEmbeddingStats();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to delete embeddings');
    }
  };

  const navigationItems = [
    {
      id: 'users',
      label: 'User Management',
      icon: Users,
      description: 'Manage users and permissions'
    },
    {
      id: 'embeddings',
      label: 'Embedding Management',
      icon: Brain,
      description: 'Manage AI embeddings and search models'
    }
  ];

  return (
    <div className="flex h-screen bg-gray-50" style={{height: 'calc(100vh - 80px)'}}>
      {/* Left Sidebar */}
      <div className="w-64 bg-white shadow-lg">
        <div className="p-6">
          <h1 className="text-xl font-bold text-gray-900 mb-6">Admin Panel</h1>
          <nav className="space-y-2">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as 'users' | 'embeddings')}
                  className={`w-full flex items-start gap-3 px-4 py-3 rounded-lg text-left transition-colors ${
                    activeSection === item.id
                      ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-700'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Icon className="w-5 h-5 mt-0.5" />
                  <div>
                    <div className="font-medium">{item.label}</div>
                    <div className="text-sm opacity-75">{item.description}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-8">
          {/* User Management Section */}
          {activeSection === 'users' && (
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">User Management</h2>
              
              {/* User Tabs */}
              <div className="border-b border-gray-200 mb-6">
                <nav className="-mb-px flex space-x-8">
                  {(['view', 'add', 'update'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveUserTab(tab)}
                      className={`py-2 px-1 border-b-2 font-medium text-sm capitalize ${
                        activeUserTab === tab
                          ? 'border-blue-500 text-blue-600'
                          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {tab} Users
                    </button>
                  ))}
                </nav>
              </div>

              {/* Error Display */}
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
                  {error}
                </div>
              )}

              {/* View Users Tab */}
              {activeUserTab === 'view' && (
                <div>
                  {loading ? (
                    <div className="text-center py-8">Loading users...</div>
                  ) : (
                    <div className="bg-white shadow rounded-lg overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              User
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              Role
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              Created
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {users.map((user) => (
                            <tr key={user.id}>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div>
                                  <div className="text-sm font-medium text-gray-900">{user.username}</div>
                                  <div className="text-sm text-gray-500">{user.email}</div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                  user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'
                                }`}>
                                  {user.role}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {new Date(user.created_at).toLocaleDateString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Add User Tab */}
              {activeUserTab === 'add' && (
                <div className="bg-white shadow rounded-lg p-6">
                  <h3 className="text-lg font-medium mb-4">Add New User</h3>
                  <form onSubmit={handleAddUser} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Username</label>
                      <input
                        type="text"
                        required
                        value={formData.username}
                        onChange={(e) => setFormData({...formData, username: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Email</label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({...formData, email: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Password</label>
                      <input
                        type="password"
                        required
                        value={formData.password}
                        onChange={(e) => setFormData({...formData, password: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Role</label>
                      <select
                        value={formData.role}
                        onChange={(e) => setFormData({...formData, role: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      Add User
                    </button>
                  </form>
                </div>
              )}

              {/* Update User Tab */}
              {activeUserTab === 'update' && (
                <div className="bg-white shadow rounded-lg p-6">
                  <h3 className="text-lg font-medium mb-4">Update User</h3>
                  <form onSubmit={handleUpdateUser} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Select User</label>
                      <select
                        value={updateId}
                        onChange={(e) => {
                          setUpdateId(e.target.value);
                          const user = users.find(u => u.id.toString() === e.target.value);
                          if (user) {
                            setUpdateData({
                              username: user.username,
                              email: user.email,
                              role: user.role
                            });
                          }
                        }}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">Select a user...</option>
                        {users.map((user) => (
                          <option key={user.id} value={user.id}>{user.username}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Username</label>
                      <input
                        type="text"
                        required
                        value={updateData.username}
                        onChange={(e) => setUpdateData({...updateData, username: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Email</label>
                      <input
                        type="email"
                        required
                        value={updateData.email}
                        onChange={(e) => setUpdateData({...updateData, email: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Role</label>
                      <select
                        value={updateData.role}
                        onChange={(e) => setUpdateData({...updateData, role: e.target.value})}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      Update User
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Embedding Management Section */}
          {activeSection === 'embeddings' && (
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Embedding Management</h2>
              
              {/* Embedding Tabs */}
              <div className="border-b border-gray-200 mb-6">
                <nav className="-mb-px flex space-x-8">
                  {(['overview', 'create', 'models'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveEmbeddingTab(tab)}
                      className={`py-2 px-1 border-b-2 font-medium text-sm capitalize ${
                        activeEmbeddingTab === tab
                          ? 'border-blue-500 text-blue-600'
                          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {tab === 'overview' ? 'Overview' : tab === 'create' ? 'Create Embeddings' : 'Ollama Models'}
                    </button>
                  ))}
                </nav>
              </div>

              {/* Error Display */}
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
                  {error}
                  <button
                    onClick={() => setError(null)}
                    className="ml-4 text-red-500 hover:text-red-700"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Overview Tab */}
              {activeEmbeddingTab === 'overview' && embeddingStats && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white p-6 rounded-lg shadow">
                      <div className="flex items-center">
                        <Database className="w-8 h-8 text-blue-600" />
                        <div className="ml-4">
                          <p className="text-sm font-medium text-gray-600">Total Parts</p>
                          <p className="text-2xl font-bold text-gray-900">{embeddingStats.total_parts}</p>
                        </div>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-lg shadow">
                      <div className="flex items-center">
                        <Brain className="w-8 h-8 text-green-600" />
                        <div className="ml-4">
                          <p className="text-sm font-medium text-gray-600">Embeddings Created</p>
                          <p className="text-2xl font-bold text-gray-900">{embeddingStats.total_embeddings || embeddingStats.indexed_count}</p>
                        </div>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-lg shadow">
                      <div className="flex items-center">
                        <BarChart3 className="w-8 h-8 text-purple-600" />
                        <div className="ml-4">
                          <p className="text-sm font-medium text-gray-600">Coverage</p>
                          <p className="text-2xl font-bold text-gray-900">{embeddingStats.coverage_percentage.toFixed(1)}%</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white shadow rounded-lg p-6">
                    <h3 className="text-lg font-medium mb-4">Configuration</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Model:</span>
                        <span className="font-medium">{embeddingStats.ollama_model || embeddingStats.model || 'Not set'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Ollama URL:</span>
                        <span className="font-medium">{embeddingStats.ollama_url}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Status:</span>
                        <span className={`font-medium ${embeddingStats.is_indexed || embeddingStats.total_embeddings > 0 ? 'text-green-600' : 'text-yellow-600'}`}>
                          {embeddingStats.is_indexed || embeddingStats.total_embeddings > 0 ? 'Ready' : 'Not Ready'}
                        </span>
                      </div>
                    </div>
                    {(embeddingStats.total_embeddings > 0 || embeddingStats.is_indexed) && (
                      <button
                        onClick={deleteEmbeddings}
                        className="mt-4 bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                      >
                        Delete Embeddings
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Create Embeddings Tab */}
              {activeEmbeddingTab === 'create' && (
                <div className="bg-white shadow rounded-lg p-6">
                  <h3 className="text-lg font-medium mb-4">Create Embeddings</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Ollama URL</label>
                      <input
                        type="url"
                        value={ollamaUrl}
                        onChange={(e) => setOllamaUrl(e.target.value)}
                        className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Select Model for Embeddings
                        <span className="ml-2 text-xs text-gray-500">({availableModels.length} models available)</span>
                      </label>
                      <div className="flex gap-2 mt-1">
                        <select
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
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
                            console.log('Admin refresh models clicked');
                            fetchAvailableModels();
                          }}
                          disabled={testConnectionLoading}
                          className="px-3 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 disabled:opacity-50"
                          title="Refresh model list"
                        >
                          ↻
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <button
                        onClick={testOllamaConnection}
                        disabled={testConnectionLoading}
                        className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 disabled:opacity-50"
                      >
                        {testConnectionLoading ? 'Testing...' : 'Test Connection'}
                      </button>
                      <button
                        onClick={createEmbeddings}
                        disabled={creatingEmbeddings || !selectedModel}
                        className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      >
                        {creatingEmbeddings ? 'Creating...' : 'Create Embeddings'}
                      </button>
                    </div>
                    {testResult && (
                      <div className={`p-3 rounded ${testResult.includes('successfully') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                        {testResult}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Models Tab */}
              {activeEmbeddingTab === 'models' && (
                <div className="space-y-6">
                  <div className="bg-white shadow rounded-lg p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-medium">Available Ollama Models</h3>
                      <button
                        onClick={() => {
                          console.log('Models tab refresh clicked');
                          fetchAvailableModels();
                        }}
                        disabled={testConnectionLoading}
                        className="px-3 py-1 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      >
                        Refresh Models
                      </button>
                    </div>
                    {availableModels.length > 0 ? (
                      <div className="space-y-3">
                        {availableModels.map((model) => (
                          <div key={model.name} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                            <div>
                              <div className="font-medium">{model.name}</div>
                              <div className="text-sm text-gray-500">
                                Size: {(model.size / 1024 / 1024 / 1024).toFixed(1)}GB
                              </div>
                            </div>
                            <button
                              onClick={() => pullOllamaModel(model.name)}
                              disabled={pullingModel === model.name}
                              className="bg-green-600 text-white px-3 py-1 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50"
                            >
                              {pullingModel === model.name ? 'Pulling...' : 'Pull'}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-gray-500">No models available. Make sure Ollama is running.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Admin;