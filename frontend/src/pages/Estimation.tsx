import React, { useState, useEffect, useCallback, useRef } from 'react'
import api from '../services/api'
import { useAuth } from '../services/auth'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import { Line } from 'react-chartjs-2'

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
)

interface EstimationList {
  id: number
  name: string
  user_id: number
  created_at: string
  updated_at: string
}

interface EstimationItem {
  id: number
  product_code: string
  product_name: string
  quantity: number
  unit_price: number
  notes: string
}

interface MLPrediction {
  model_name: string
  price_usd: number
}

interface EnsemblePrediction {
  method: string
  price_usd: number
}

interface ItemPrediction {
  part_code: string
  individual_predictions: MLPrediction[]
  ensemble_predictions: EnsemblePrediction[]
  recommended_price_usd: number
  latest_actual_price_usd: number
  prediction_date: string
  data_points_count: number
}

interface EstimationResult {
  list_id: number
  total_cost_irr: number
  total_cost_usd: number
  currency: string
  exchange_rate: number
  calculated_at: string
  items: Array<{
    part_code: string
    description: string
    quantity: number
    unit_price_irr: number
    unit_price_usd: number
    total_price_irr: number
    total_price_usd: number
    price_source: string
  }>
  predictions?: ItemPrediction[]
}

interface PriceHistory {
  product_code: string
  product_name: string
  history: Array<{
    date: string
    date_shamsi: string
    purchase_date_shamsi: string
    price: number
    quantity: number
    transaction_type: string
    exchange_rate: number
  }>
}

interface PartSearchResultProps {
  part: any
  onAddPart: (part: any, quantity: number) => void
}

const PartSearchResult: React.FC<PartSearchResultProps> = ({ part, onAddPart }) => {
  const [quantity, setQuantity] = useState(1)

  const handleAddPart = () => {
    onAddPart(part, quantity)
  }

  const incrementQuantity = () => {
    setQuantity(prev => prev + 1)
  }

  const decrementQuantity = () => {
    setQuantity(prev => Math.max(1, prev - 1))
  }

  return (
    <div className="px-3 py-2 hover:bg-gray-50 border-b border-gray-100">
      <div className="flex items-center justify-between">
        <div className="flex-1 cursor-pointer" onClick={handleAddPart}>
          <div className="font-medium text-gray-900">{part.product_code}</div>
          <div className="text-sm text-gray-600">{part.product_name}</div>
        </div>
        <div className="flex items-center space-x-2 ml-4">
          <div className="flex items-center border border-gray-300 rounded">
            <button
              onClick={decrementQuantity}
              className="px-2 py-1 text-gray-600 hover:bg-gray-100 focus:outline-none"
            >
              -
            </button>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-12 text-center border-x border-gray-300 py-1 text-sm"
            />
            <button
              onClick={incrementQuantity}
              className="px-2 py-1 text-gray-600 hover:bg-gray-100 focus:outline-none"
            >
              +
            </button>
          </div>
          <button
            onClick={handleAddPart}
            className="px-3 py-1 bg-indigo-600 text-white text-sm rounded hover:bg-indigo-700 focus:outline-none"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  )
}

interface ListItemProps {
  item: EstimationItem
  onUpdateQuantity: (itemId: number, quantity: number) => void
  onSelectItem: (item: EstimationItem) => void
  onRemoveItem: (itemId: number) => void
  isSelected: boolean
}

const ListItem: React.FC<ListItemProps> = ({ item, onUpdateQuantity, onSelectItem, onRemoveItem, isSelected }) => {
  const [quantity, setQuantity] = useState(item.quantity)

  const incrementQuantity = () => {
    const newQuantity = quantity + 1
    setQuantity(newQuantity)
    onUpdateQuantity(item.id, newQuantity)
  }

  const decrementQuantity = () => {
    const newQuantity = Math.max(1, quantity - 1)
    setQuantity(newQuantity)
    onUpdateQuantity(item.id, newQuantity)
  }

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuantity = Math.max(1, parseInt(e.target.value) || 1)
    setQuantity(newQuantity)
    onUpdateQuantity(item.id, newQuantity)
  }

  const handleRemoveItem = () => {
    if (window.confirm('Are you sure you want to remove this item from the list?')) {
      onRemoveItem(item.id)
    }
  }

  return (
    <div 
      key={item.id} 
      className={`px-4 py-3 cursor-pointer transition-colors ${
        isSelected ? 'bg-blue-50 border-l-4 border-l-blue-500' : 'hover:bg-gray-50'
      }`}
      onClick={() => onSelectItem(item)}
    >
      <div className="grid grid-cols-12 gap-4 text-sm">
        <div className="col-span-3 font-medium text-gray-900">
          {item.product_code}
        </div>
        <div className="col-span-5 text-gray-600">
          {item.product_name}
        </div>
        <div className="col-span-3">
          <div className="flex items-center border border-gray-300 rounded w-24" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={decrementQuantity}
              className="px-2 py-1 text-gray-600 hover:bg-gray-100 focus:outline-none"
            >
              -
            </button>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={handleQuantityChange}
              className="w-12 text-center border-x border-gray-300 py-1 text-sm"
            />
            <button
              onClick={incrementQuantity}
              className="px-2 py-1 text-gray-600 hover:bg-gray-100 focus:outline-none"
            >
              +
            </button>
          </div>
        </div>
        <div className="col-span-1">
          <button
            onClick={handleRemoveItem}
            className="px-2 py-1 text-red-600 hover:bg-red-100 focus:outline-none rounded"
            title="Remove item"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  )
}

interface PriceHistoryChartProps {
  priceHistory: PriceHistory | null
  loading: boolean
  parseDate: (dateStr: string) => Date
  fullSize?: boolean
}

const PriceHistoryChart: React.FC<PriceHistoryChartProps> = ({ priceHistory, loading, parseDate, fullSize = false }) => {
  const chartRef = useRef<ChartJS<'line'>>(null)
  
  // Assume conversion rate (adjust as needed)
  const rialToDollarRate = 50000 // 1 USD = 50,000 IRR

  if (loading) {
    return (
      <div className={`flex items-center justify-center ${fullSize ? 'h-full' : 'h-64'}`}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
          <div className="text-sm text-gray-500 mt-2">Loading price history...</div>
        </div>
      </div>
    )
  }

  if (!priceHistory || !priceHistory.history || priceHistory.history.length === 0) {
    return (
      <div className={`flex items-center justify-center ${fullSize ? 'h-full' : 'h-64'}`}>
        <div className="text-center text-gray-500">
          <div className="text-lg font-medium mb-2">No Price Data</div>
          <div className="text-sm">No historical price data available for this part.</div>
        </div>
      </div>
    )
  }

  const chartData = {
    labels: priceHistory.history.map(item => 
      item.purchase_date_shamsi || item.date_shamsi
    ),
    datasets: [
      {
        label: 'Price (IRR)',
        data: priceHistory.history.map(item => item.price),
        borderColor: 'rgb(79, 70, 229)',
        backgroundColor: 'rgba(79, 70, 229, 0.1)',
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        yAxisID: 'y',
      },
      {
        label: 'Price (USD)',
        data: priceHistory.history.map(item => item.price / item.exchange_rate),
        borderColor: 'rgb(16, 185, 129)',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        yAxisID: 'y1',
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        text: fullSize ? 14 : 12,
      },
      title: {
        display: true,
        text: fullSize ? 'Price History - Full View' : 'Price History',
        font: {
          size: fullSize ? 18 : 14,
        },
      },
      tooltip: {
        callbacks: {
          title: function(context: any) {
            const index = context[0].dataIndex
            const item = priceHistory.history[index]
            const titles = [
              `Gregorian: ${parseDate(item.date).toLocaleDateString('en-US')}`,
              `Purchase Date: ${item.purchase_date_shamsi || item.date_shamsi}`
            ]
            if (item.purchase_date_shamsi && item.purchase_date_shamsi !== item.date_shamsi) {
              titles.push(`Request Date: ${item.date_shamsi}`)
            }
            return titles
          },
          label: function(context: any) {
            let label = context.dataset.label || ''
            if (label) {
              label += ': '
            }
            if (context.dataset.label === 'Price (IRR)') {
              label += context.parsed.y.toLocaleString('en-US') + ' IRR'
            } else {
              label += '$' + context.parsed.y.toFixed(2)
            }
            return label
          }
        }
      }
    },
    scales: {
      y: {
        type: 'linear' as const,
        display: true,
        position: 'left' as const,
        beginAtZero: false,
        title: {
          display: true,
          text: 'Price (IRR)',
          font: {
            size: fullSize ? 14 : 12,
          },
        },
        grid: {
          drawOnChartArea: true,
        },
      },
      y1: {
        type: 'linear' as const,
        display: true,
        position: 'right' as const,
        beginAtZero: false,
        title: {
          display: true,
          text: 'Price (USD)',
          font: {
            size: fullSize ? 14 : 12,
          },
        },
        grid: {
          drawOnChartArea: false,
        },
      },
      x: {
        title: {
          display: true,
          text: 'Date',
          font: {
            size: fullSize ? 14 : 12,
          },
        },
      },
    },
  }

  return (
    <div className={`${fullSize ? 'h-full w-full' : 'h-64'}`}>
      <Line ref={chartRef} data={chartData} options={options} />
    </div>
  )
}

const Estimation: React.FC = () => {
  const { user } = useAuth()
  const [lists, setLists] = useState<EstimationList[]>([])
  const [selectedList, setSelectedList] = useState<EstimationList | null>(null)
  const [listItems, setListItems] = useState<EstimationItem[]>([])
  const [calculationResult, setCalculationResult] = useState<EstimationResult | null>(null)
  const [newListName, setNewListName] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searchMode, setSearchMode] = useState<'normal' | 'ai' | 'request'>('normal')
  const [aiSearchResults, setAiSearchResults] = useState<any[]>([])
  const [aiSearchLoading, setAiSearchLoading] = useState(false)
  const [requestSearchResults, setRequestSearchResults] = useState<any[]>([])
  const [requestSearchLoading, setRequestSearchLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [listsLoading, setListsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedItem, setSelectedItem] = useState<EstimationItem | null>(null)
  const [priceHistory, setPriceHistory] = useState<PriceHistory | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [showChartModal, setShowChartModal] = useState(false)
  const [mlPredictionData, setMlPredictionData] = useState<ItemPrediction | null>(null)
  const [showMLDialog, setShowMLDialog] = useState(false)
  const [mlLoading, setMlLoading] = useState(false)

  // Function to parse YYYY-MM-DD format dates (standard ISO format)
  const parseDate = (dateStr: string) => {
    try {
      // Direct parsing for YYYY-MM-DD format
      const date = new Date(dateStr)
      
      // Validate
      if (isNaN(date.getTime())) {
        console.warn('Invalid date:', dateStr)
        return new Date() // Fallback
      }
      
      return date
    } catch (error) {
      console.error('Date parsing error:', dateStr, error)
      return new Date() // Fallback
    }
  }

  const loadLists = useCallback(async () => {
    setListsLoading(true)
    try {
      const response = await api.get('/estimations')
      setLists(response.data || [])
    } catch (err: any) {
      setError('Failed to load estimation lists')
      setLists([])
    } finally {
      setListsLoading(false)
    }
  }, [])

  // Load estimation lists when user is authenticated
  useEffect(() => {
    if (user) {
      loadLists()
    }
  }, [user, loadLists])

  const createList = async () => {
    if (!newListName.trim()) return

    try {
      const response = await api.post('/estimations', { name: newListName })
      setLists([response.data, ...lists])
      setNewListName('')
      setSelectedList(response.data)
      loadListItems(response.data.id)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create list')
    }
  }

  const loadListItems = async (listId: number) => {
    try {
      const response = await api.get(`/estimations/${listId}`)
      setListItems(response.data.items || [])
    } catch (err: any) {
      setError('Failed to load list items')
      setListItems([])
    }
  }

  const searchParts = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([])
      setAiSearchResults([])
      setRequestSearchResults([])
      return
    }

    if (searchMode === 'ai') {
      // AI-powered RAG search
      setAiSearchLoading(true)
      try {
        // Use Go vectors if available, then fallback to SQLite
        let endpoint = '/api/rag/search'
        try {
          await fetch('/api/go-vectors/stats')
          endpoint = '/api/rag/search-go'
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
            top_k: 10,
            threshold: 0.5,
          }),
        })

        if (response.ok) {
          const data = await response.json()
          setAiSearchResults(data.results || [])
          setSearchResults([])
          setRequestSearchResults([])
        } else {
          const error = await response.json()
          alert('AI search failed: ' + error.error)
          setAiSearchResults([])
        }
      } catch (error) {
        console.error('AI search failed:', error)
        alert('AI search failed. Please check if embeddings are created.')
        setAiSearchResults([])
      } finally {
        setAiSearchLoading(false)
      }
    } else if (searchMode === 'request') {
      // Request number search
      setRequestSearchLoading(true)
      try {
        const response = await api.get(`/parts/search-by-request?request_number=${encodeURIComponent(query)}`)
        setRequestSearchResults(response.data.parts || [])
        setSearchResults([])
        setAiSearchResults([])
      } catch (err: any) {
        setError('Request search failed')
        setRequestSearchResults([])
        setSearchResults([])
        setAiSearchResults([])
      } finally {
        setRequestSearchLoading(false)
      }
    } else {
      // Normal search
      try {
        const response = await api.get(`/parts/search?q=${encodeURIComponent(query)}`)
        setSearchResults(response.data || [])
        setAiSearchResults([])
        setRequestSearchResults([])
      } catch (err: any) {
        setError('Search failed')
        setSearchResults([])
        setAiSearchResults([])
        setRequestSearchResults([])
      }
    }
  }

  const addPartToList = async (part: any, quantity: number = 1) => {
    if (!selectedList) return

    try {
      const item = {
        product_code: part.product_code,
        quantity: quantity,
        unit_price: 0,
        notes: ''
      }

      await api.post(`/estimations/${selectedList.id}/items`, item)
      loadListItems(selectedList.id)
      setSearchQuery('')
      setSearchResults([])
    } catch (err: any) {
      console.error('Failed to add part:', err)
      alert('Failed to add part: ' + (err.response?.data?.error || err.message))
    }
  }

  const addAllPartsFromRequest = async (parts: any[]) => {
    if (!selectedList) return

    try {
      // Add each part to the estimation list
      for (const part of parts) {
        const item = {
          product_code: part.product_code,
          quantity: parseInt(part.request_quantity) || 1, // Use request quantity if available
          unit_price: 0,
          notes: `From request ${searchQuery}`
        }

        await api.post(`/estimations/${selectedList.id}/items`, item)
      }
      
      loadListItems(selectedList.id)
      setSearchQuery('')
      setRequestSearchResults([])
      alert(`Successfully added ${parts.length} parts from request ${searchQuery} to the estimation list.`)
    } catch (err: any) {
      console.error('Failed to add parts from request:', err)
      alert('Failed to add parts from request: ' + (err.response?.data?.error || err.message))
    }
  }

  const updateItemQuantity = async (itemId: number, newQuantity: number) => {
    try {
      console.log('Updating item', itemId, 'to quantity', newQuantity)
      const response = await api.put(`/estimations/items/${itemId}`, { quantity: newQuantity })
      console.log('Update response:', response.data)
      // Reload the list to get updated data
      loadListItems(selectedList!.id)
    } catch (err: any) {
      console.error('Update error:', err)
      setError(err.response?.data?.error || 'Failed to update quantity')
    }
  }

  const removeItem = async (itemId: number) => {
    try {
      console.log('Removing item', itemId)
      await api.delete(`/estimations/items/${itemId}`)
      console.log('Item removed successfully')
      // Reload the list to get updated data
      if (selectedList) {
        loadListItems(selectedList.id)
      }
      // Clear selected item if it was the one removed
      if (selectedItem?.id === itemId) {
        setSelectedItem(null)
        setPriceHistory(null)
      }
    } catch (err: any) {
      console.error('Remove error:', err)
      setError(err.response?.data?.error || 'Failed to remove item')
    }
  }

  const loadPriceHistory = async (item: EstimationItem) => {
    setSelectedItem(item)
    setHistoryLoading(true)
    try {
      const response = await api.get(`/parts/${item.product_code}/price-history`)
      console.log('Price history response:', response.data)
      if (response.data && response.data.history) {
        console.log('Sample dates from API:', response.data.history.slice(0, 3).map((h: any) => h.date))
      }
      setPriceHistory(response.data)
    } catch (err: any) {
      console.error('Failed to load price history:', err)
      setPriceHistory(null)
    } finally {
      setHistoryLoading(false)
    }
  }

  const deleteList = async (listId: number, listName: string) => {
    if (!window.confirm(`Are you sure you want to delete "${listName}"? This action cannot be undone.`)) {
      return
    }

    try {
      await api.delete(`/estimations/${listId}`)
      
      // Remove from local state
      setLists(lists.filter(list => list.id !== listId))
      
      // Clear selected list if it was the deleted one
      if (selectedList?.id === listId) {
        setSelectedList(null)
        setListItems([])
        setCalculationResult(null)
      }
      
      // Show success message
      setError('')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete list')
    }
  }

  const calculateEstimation = async () => {
    if (!selectedList) return

    setLoading(true)
    try {
      const response = await api.post(`/estimations/${selectedList.id}/calculate`)
      setCalculationResult(response.data)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Calculation failed')
    } finally {
      setLoading(false)
    }
  }

  const showMLPrediction = async (partCode: string) => {
    setMlLoading(true)
    try {
      const response = await api.get(`/parts/${partCode}/ml-prediction`)
      setMlPredictionData(response.data)
      setShowMLDialog(true)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load ML prediction')
    } finally {
      setMlLoading(false)
    }
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      searchParts(searchQuery)
    }, 300)

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-6 w-full max-w-none">
      {/* Left Panel - Lists Management */}
      <div className="w-80 bg-white shadow rounded-lg p-6 overflow-y-auto">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Estimation Lists</h2>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* Create New List */}
        <div className="mb-6">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Create New List</h3>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="List name..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
            />
            <button
              onClick={createList}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            >
              Create
            </button>
          </div>
        </div>

        {/* History Lists */}
        <div className="mb-6">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Your Lists</h3>
          {listsLoading ? (
            <div className="text-center py-4">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600"></div>
              <div className="text-sm text-gray-500 mt-2">Loading lists...</div>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {lists && lists.length > 0 ? (
                lists.map((list) => (
                  <div
                    key={list.id}
                    className={`border rounded-lg p-3 cursor-pointer transition-colors ${
                      selectedList?.id === list.id
                        ? 'border-indigo-500 bg-indigo-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div 
                      className="flex justify-between items-start"
                      onClick={() => {
                        setSelectedList(list)
                        loadListItems(list.id)
                        setCalculationResult(null)
                      }}
                    >
                      <div>
                        <div className="font-medium text-gray-900 text-sm">{list.name}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {new Date(list.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteList(list.id, list.name)
                        }}
                        className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition-colors"
                        title="Delete list"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-4 text-gray-500 text-sm">
                  No lists found. Create your first list.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Center Panel - Current List & Results */}
      <div className="flex-1 space-y-6 overflow-y-auto">
        {selectedList ? (
          <div>
            {/* Current List Header */}
            <div className="bg-white shadow rounded-lg p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Current List: {selectedList.name}
                </h2>
                {listItems && listItems.length > 0 && (
                  <button
                    onClick={calculateEstimation}
                    disabled={loading}
                    className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50 text-sm"
                  >
                    {loading ? 'Calculating...' : 'Calculate Estimation'}
                  </button>
                )}
              </div>

              {/* Add Parts */}
              <div className="mb-6">
                <h3 className="text-lg font-medium text-gray-900 mb-3">Add Parts</h3>
                
                {/* Search Mode Toggle */}
                <div className="flex gap-2 mb-3">
                  <button
                    onClick={() => setSearchMode('normal')}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                      searchMode === 'normal' 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    Normal Search
                  </button>
                  <button
                    onClick={() => setSearchMode('ai')}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                      searchMode === 'ai' 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    AI Search
                  </button>
                  <button
                    onClick={() => setSearchMode('request')}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                      searchMode === 'request' 
                        ? 'bg-green-600 text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    Request Search
                  </button>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder={
                      searchMode === 'normal' 
                        ? "Search by product code or description..." 
                        : searchMode === 'ai'
                        ? "Describe the part you're looking for..."
                        : "Enter request number..."
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {(loading || aiSearchLoading || requestSearchLoading) && (
                    <div className="absolute right-3 top-2.5">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                    </div>
                  )}
                </div>

                {/* Loading Indicator */}
                {aiSearchLoading && (
                  <div className="mt-2 text-sm text-blue-600 flex items-center">
                    <div className="animate-spin rounded-full h-3 w-3 border-b border-blue-600 mr-2"></div>
                    AI searching...
                  </div>
                )}

                {requestSearchLoading && (
                  <div className="mt-2 text-sm text-green-600 flex items-center">
                    <div className="animate-spin rounded-full h-3 w-3 border-b border-green-600 mr-2"></div>
                    Searching request...
                  </div>
                )}

                {/* Normal Search Results */}
                {searchMode === 'normal' && searchResults && searchResults.length > 0 && (
                  <div className="mt-2 border border-gray-200 rounded-md max-h-60 overflow-y-auto">
                    {searchResults.map((part) => (
                      <PartSearchResult 
                        key={part.product_code} 
                        part={part} 
                        onAddPart={addPartToList}
                      />
                    ))}
                  </div>
                )}

                {/* AI Search Results */}
                {searchMode === 'ai' && aiSearchResults && aiSearchResults.length > 0 && (
                  <div className="mt-2 border border-blue-200 rounded-md max-h-60 overflow-y-auto bg-blue-50">
                    {aiSearchResults.map((result) => (
                      <div key={result.part.product_code} className="px-3 py-2 hover:bg-blue-100 border-b border-blue-100">
                        <div className="flex items-center justify-between">
                          <div className="flex-1 cursor-pointer" onClick={() => addPartToList(result.part, 1)}>
                            <div className="flex items-center gap-2">
                              <div className="font-medium text-gray-900">{result.part.product_code}</div>
                              <div className="text-xs bg-blue-200 text-blue-800 px-2 py-1 rounded">
                                {Math.round((result.score || 0) * 100)}% match
                              </div>
                            </div>
                            <div className="text-sm text-gray-600">{result.part.product_name}</div>
                          </div>
                          <button
                            onClick={() => addPartToList(result.part, 1)}
                            className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 focus:outline-none"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Request Search Results */}
                {searchMode === 'request' && requestSearchResults && requestSearchResults.length > 0 && (
                  <div className="mt-2 border border-green-200 rounded-md max-h-60 overflow-y-auto bg-green-50">
                    <div className="px-3 py-2 border-b border-green-200 bg-green-100">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-green-800">
                          Request {searchQuery} - {requestSearchResults.length} parts found
                        </div>
                        <button
                          onClick={() => addAllPartsFromRequest(requestSearchResults)}
                          className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 focus:outline-none"
                        >
                          Add All ({requestSearchResults.length})
                        </button>
                      </div>
                    </div>
                    {requestSearchResults.map((part) => (
                      <div key={part.product_code} className="px-3 py-2 hover:bg-green-100 border-b border-green-100">
                        <div className="flex items-center justify-between">
                          <div className="flex-1 cursor-pointer" onClick={() => addPartToList(part, parseInt(part.request_quantity) || 1)}>
                            <div className="flex items-center gap-2">
                              <div className="font-medium text-gray-900">{part.product_code}</div>
                              <div className="text-xs bg-green-200 text-green-800 px-2 py-1 rounded">
                                Qty: {part.request_quantity || '1'}
                              </div>
                              <div className="text-xs bg-gray-200 text-gray-700 px-2 py-1 rounded">
                                {part.measurement_unit || 'unit'}
                              </div>
                            </div>
                            <div className="text-sm text-gray-600">{part.product_name}</div>
                            {part.unit_price && (
                              <div className="text-xs text-gray-500">Price: ${part.unit_price}</div>
                            )}
                          </div>
                          <button
                            onClick={() => addPartToList(part, parseInt(part.request_quantity) || 1)}
                            className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 focus:outline-none"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* No Results Message */}
                {searchQuery && !loading && !aiSearchLoading && !requestSearchLoading && 
                 ((searchMode === 'normal' && (!searchResults || searchResults.length === 0)) ||
                  (searchMode === 'ai' && (!aiSearchResults || aiSearchResults.length === 0)) ||
                  (searchMode === 'request' && (!requestSearchResults || requestSearchResults.length === 0))) && (
                  <div className="mt-2 text-center py-3 text-gray-500 text-sm">
                    {searchMode === 'normal' ? 'No parts found.' : 
                     searchMode === 'ai' ? 'No similar parts found.' : 
                     'No request found or no parts in this request.'}
                  </div>
                )}
              </div>

              {/* List Items */}
              {listItems && listItems.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-3">List Items</h3>
                  <div className="border border-gray-200 rounded-md">
                    <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                      <div className="grid grid-cols-12 gap-4 text-sm font-medium text-gray-700">
                        <div className="col-span-4">MESC Code</div>
                        <div className="col-span-6">Description</div>
                        <div className="col-span-2">Quantity</div>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-200">
                      {listItems && listItems.map((item) => (
                        <ListItem 
                          key={item.id} 
                          item={item} 
                          onUpdateQuantity={updateItemQuantity}
                          onSelectItem={loadPriceHistory}
                          onRemoveItem={removeItem}
                          isSelected={selectedItem?.id === item.id}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Calculation Results */}
            {calculationResult && (
              <div className="bg-white shadow rounded-lg">
                <div className="px-4 py-5 sm:p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Estimation Results</h3>
                  
                  <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="text-2xl font-bold text-green-900 mb-2">
                      Total Cost: ${calculationResult.total_cost_usd.toFixed(2)} USD
                    </div>
                    <div className="text-lg font-semibold text-green-800 mb-2">
                      {calculationResult.total_cost_irr.toLocaleString()} IRR
                    </div>
                    <div className="text-sm text-green-700">
                      Exchange Rate: 1 USD = {calculationResult.exchange_rate.toLocaleString()} IRR
                    </div>
                    <div className="text-sm text-green-600">
                      Calculated: {new Date(calculationResult.calculated_at).toLocaleString()}
                    </div>
                  </div>

                  <div className="border border-gray-200 rounded-md">
                    <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                      <div className="grid grid-cols-12 gap-4 text-sm font-medium text-gray-700">
                        <div className="col-span-2">Part Code</div>
                        <div className="col-span-3">Description</div>
                        <div className="col-span-1 text-center">Qty</div>
                        <div className="col-span-2">Unit Price</div>
                        <div className="col-span-2">Total</div>
                        <div className="col-span-1">ML</div>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-200">
                      {calculationResult.items && calculationResult.items.map((item, index) => (
                        <div key={index} className="px-4 py-3">
                          <div className="grid grid-cols-12 gap-4 text-sm items-center">
                            {/* Part Code */}
                            <div className="col-span-2 font-medium text-gray-900">
                              {item.part_code}
                            </div>
                            
                            {/* Description */}
                            <div className="col-span-3 text-gray-600">
                              {item.description}
                            </div>
                            
                            {/* Quantity */}
                            <div className="col-span-1 text-gray-900 text-center">
                              {item.quantity}
                            </div>
                            
                            {/* Unit Price */}
                            <div className="col-span-2">
                              <div className="text-gray-900 text-sm">
                                ${item.unit_price_usd.toFixed(2)} USD
                              </div>
                              <div className="text-xs text-gray-500">
                                {item.unit_price_irr.toLocaleString()} IRR
                              </div>
                              {item.price_source && (
                                <div className="text-xs text-blue-600 mt-1 truncate" title={item.price_source}>
                                  {item.price_source}
                                </div>
                              )}
                            </div>
                            
                            {/* Total */}
                            <div className="col-span-2">
                              <div className="font-medium text-gray-900 text-sm">
                                ${item.total_price_usd.toFixed(2)} USD
                              </div>
                              <div className="text-xs text-gray-500">
                                {item.total_price_irr.toLocaleString()} IRR
                              </div>
                            </div>
                            
                            {/* ML Button */}
                            <div className="col-span-1 flex items-center justify-center">
                              <button
                                onClick={() => showMLPrediction(item.part_code)}
                                className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                                title="Show ML Price Prediction"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ML Predictions */}
                  {calculationResult.predictions && calculationResult.predictions.length > 0 && (
                    <div className="mt-6">
                      <h4 className="text-lg font-semibold text-gray-900 mb-4">Machine Learning Price Predictions</h4>
                      <div className="space-y-4">
                        {calculationResult.predictions.map((prediction, index) => (
                          <div key={index} className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                            <div className="flex justify-between items-start mb-3">
                              <div>
                                <h5 className="font-medium text-gray-900">Part {prediction.part_code}</h5>
                                <div className="text-sm text-gray-600">
                                  Based on {prediction.data_points_count} historical data points
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-lg font-bold text-green-700">
                                  Recommended: ${prediction.recommended_price_usd.toFixed(2)} USD
                                </div>
                                <div className="text-sm text-gray-600">
                                  Latest: ${prediction.latest_actual_price_usd.toFixed(2)} USD
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <h6 className="font-medium text-gray-700 mb-2">Individual Models</h6>
                                <div className="space-y-1 text-sm">
                                  {prediction.individual_predictions.map((model, idx) => (
                                    <div key={idx} className="flex justify-between">
                                      <span className="text-gray-600">{model.model_name}</span>
                                      <span className="font-medium">${model.price_usd.toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <h6 className="font-medium text-gray-700 mb-2">Ensemble Methods</h6>
                                <div className="space-y-1 text-sm">
                                  {prediction.ensemble_predictions.map((ensemble, idx) => (
                                    <div key={idx} className="flex justify-between">
                                      <span className="text-gray-600">{ensemble.method}</span>
                                      <span className="font-medium">${ensemble.price_usd.toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div className="text-xs text-gray-500 mt-2">
                              Predicted on: {prediction.prediction_date}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white shadow rounded-lg p-8 text-center">
            <h3 className="text-lg font-medium text-gray-900 mb-2">No List Selected</h3>
            <p className="text-gray-500">
              Select a list from the left panel or create a new one to start estimating costs.
            </p>
          </div>
        )}
      </div>

      {/* Right Panel - Price History */}
      <div className="w-96 bg-white shadow rounded-lg p-6 overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-gray-900">Price History</h2>
          {priceHistory && priceHistory.history && priceHistory.history.length > 0 && (
            <button
              onClick={() => setShowChartModal(true)}
              className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
              title="Open full chart"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0a2 2 0 002 2h2a2 2 0 002-2m-6 0a2 2 0 00-2-2h2a2 2 0 00-2 2v10m-6 0a2 2 0 00-2-2h2a2 2 0 00-2 2v10" />
              </svg>
            </button>
          )}
        </div>
        
        {selectedItem ? (
          <div>
            <div className="mb-4 p-4 bg-blue-50 rounded-lg">
              <div className="font-medium text-gray-900 text-lg">{selectedItem.product_code}</div>
              <div className="text-sm text-gray-600 mt-1">{selectedItem.product_name}</div>
              <div className="text-sm text-gray-500 mt-2">
                Current Quantity: <span className="font-medium">{selectedItem.quantity}</span>
              </div>
            </div>
            
            {priceHistory && priceHistory.history && priceHistory.history.length > 0 && (
              <div className="mb-2">
                <div className="flex justify-between items-center">
                  <div className="text-xs text-gray-500">
                    Latest exchange rate: 1 USD = {priceHistory.history[priceHistory.history.length - 1].exchange_rate.toLocaleString()} IRR
                  </div>
                  <button
                    onClick={() => {
                      // Export to CSV
                      const headers = ['Date', 'Purchase Date', 'Request Date', 'Price (IRR)', 'Price (USD)', 'Quantity', 'Transaction Type', 'Exchange Rate']
                      const csvData = priceHistory.history.map(item => [
                        parseDate(item.date).toLocaleDateString('en-US'),
                        item.purchase_date_shamsi || '',
                        item.date_shamsi,
                        item.price, // Use raw number instead of formatted string
                        (item.price / item.exchange_rate).toFixed(2),
                        item.quantity,
                        item.transaction_type,
                        item.exchange_rate
                      ])
                      
                      // Proper CSV escaping
                      const escapeCSV = (value: any) => {
                        if (value === null || value === undefined) return ''
                        const stringValue = String(value)
                        // Escape quotes and wrap in quotes if contains comma, quote, or newline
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
                      link.setAttribute('download', `price_history_${selectedItem?.product_code || 'data'}.csv`)
                      link.style.visibility = 'hidden'
                      document.body.appendChild(link)
                      link.click()
                      document.body.removeChild(link)
                    }}
                    className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                  >
                    <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Export CSV
                  </button>
                </div>
              </div>
            )}
            <PriceHistoryChart 
              priceHistory={priceHistory} 
              loading={historyLoading}
              parseDate={parseDate}
            />
            
            {priceHistory && priceHistory.history && priceHistory.history.length > 0 && (
              <div className="mt-4">
                <h3 className="text-lg font-medium text-gray-900 mb-3">Recent Transactions</h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {priceHistory.history.filter(t => t.transaction_type === 'Purchase').slice(0, 5).map((transaction, index) => (
                    <div key={index} className="border border-gray-200 rounded p-3">
                      <div className="flex justify-between text-sm">
                        <div className="text-left">
                          <div className="font-medium text-gray-900 text-sm">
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
            )}
          </div>
        ) : (
          <div className="flex items-center justify-center h-64">
            <div className="text-center text-gray-500">
              <div className="text-lg font-medium mb-2">Select an Item</div>
              <div className="text-sm">Click on any item in the list to view its price history.</div>
            </div>
          </div>
        )}
      </div>

      {/* Chart Modal */}
      {showChartModal && priceHistory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
          <div className="bg-white w-full h-full max-w-none max-h-none m-0 rounded-none">
            <div className="h-full flex flex-col">
              {/* Modal Header */}
              <div className="flex justify-between items-center p-6 border-b border-gray-200">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Price History Chart</h2>
                  <p className="text-gray-600 mt-1">
                    {priceHistory.product_code} - {priceHistory.product_name}
                  </p>
                </div>
                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => {
                      // Export to CSV
                      const headers = ['Date', 'Purchase Date', 'Request Date', 'Price (IRR)', 'Price (USD)', 'Quantity', 'Transaction Type', 'Exchange Rate']
                      const csvData = priceHistory.history.map(item => [
                        parseDate(item.date).toLocaleDateString('en-US'),
                        item.purchase_date_shamsi || '',
                        item.date_shamsi,
                        item.price, // Use raw number instead of formatted string
                        (item.price / item.exchange_rate).toFixed(2),
                        item.quantity,
                        item.transaction_type,
                        item.exchange_rate
                      ])
                      
                      // Proper CSV escaping
                      const escapeCSV = (value: any) => {
                        if (value === null || value === undefined) return ''
                        const stringValue = String(value)
                        // Escape quotes and wrap in quotes if contains comma, quote, or newline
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
                      link.setAttribute('download', `price_history_${priceHistory.product_code || 'data'}.csv`)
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
                  <button
                    onClick={() => setShowChartModal(false)}
                    className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    title="Close chart"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
              
              {/* Modal Body - Full Size Chart */}
              <div className="flex-1 p-6">
                <div className="w-full h-full">
                  <PriceHistoryChart 
                    priceHistory={priceHistory} 
                    loading={false}
                    parseDate={parseDate}
                    fullSize={true}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ML Prediction Dialog */}
      {showMLDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl rounded-lg shadow-xl">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Machine Learning Price Prediction</h2>
                {mlPredictionData && (
                  <p className="text-gray-600 mt-1 text-sm">
                    Part {mlPredictionData.part_code} - Based on {mlPredictionData.data_points_count} historical data points
                  </p>
                )}
              </div>
              <button
                onClick={() => setShowMLDialog(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                title="Close dialog"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            {/* Modal Body */}
            <div className="p-6">
              {mlLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                    <div className="text-sm text-gray-500 mt-2">Loading ML prediction...</div>
                  </div>
                </div>
              ) : mlPredictionData ? (
                <div className="space-y-4">
                  {/* Summary */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <div className="text-sm font-semibold text-green-800 mb-1">Recommended Price</div>
                      <div className="text-xl font-bold text-green-900">
                        ${mlPredictionData.recommended_price_usd.toFixed(2)} USD
                      </div>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <div className="text-sm font-semibold text-blue-800 mb-1">Latest Actual Price</div>
                      <div className="text-lg font-bold text-blue-900">
                        ${mlPredictionData.latest_actual_price_usd.toFixed(2)} USD
                      </div>
                    </div>
                  </div>

                  {/* Individual Models */}
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">Individual Model Predictions</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {mlPredictionData.individual_predictions.map((model, index) => (
                        <div key={index} className="border border-gray-200 rounded-lg p-3">
                          <div className="flex justify-between items-center">
                            <span className="font-medium text-gray-900 text-sm">{model.model_name}</span>
                            <span className="font-bold text-indigo-600">
                              ${model.price_usd.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ensemble Methods */}
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">Ensemble Method Predictions</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {mlPredictionData.ensemble_predictions.map((ensemble, index) => (
                        <div key={index} className="border border-gray-200 rounded-lg p-3">
                          <div className="flex justify-between items-center">
                            <span className="font-medium text-gray-900 text-sm">{ensemble.method}</span>
                            <span className="font-bold text-green-600">
                              ${ensemble.price_usd.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="text-xs text-gray-500 text-center pt-2">
                    Predicted on: {mlPredictionData.prediction_date}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center text-gray-500">
                    <div className="text-sm font-medium mb-1">No Prediction Data</div>
                    <div className="text-xs">Unable to load ML prediction data.</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Estimation