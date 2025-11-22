import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { BarChart3 } from 'lucide-react'

interface Part {
  id: number
  product_id: number
  product_code: number
  product_name: string
}

interface PartDetails {
  part: Part
  transactions: any[]
  hierarchy: any[]
}

interface PriceHistory {
  product_code: string
  product_name: string
  history: {
    date: string
    purchase_date_shamsi: string
    date_shamsi: string
    price: number
    quantity: number
    transaction_type: string
    exchange_rate: number
  }[]
}

const Parts: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Part[]>([])
  const [selectedPart, setSelectedPart] = useState<PartDetails | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPriceHistory, setShowPriceHistory] = useState(false)
  const [priceHistory, setPriceHistory] = useState<PriceHistory | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [selectedPartForHistory, setSelectedPartForHistory] = useState<Part | null>(null)

  const searchParts = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([])
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await api.get(`/parts/search?q=${encodeURIComponent(query)}`)
      setSearchResults(response.data)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Search failed')
      setSearchResults([])
    } finally {
      setLoading(false)
    }
  }

  const getPartDetails = async (productCode: number) => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get(`/parts/${productCode}`)
      setSelectedPart(response.data)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to get part details')
    } finally {
      setLoading(false)
    }
  }

  const loadPriceHistory = async (part: Part) => {
    setSelectedPartForHistory(part)
    setHistoryLoading(true)
    try {
      const response = await api.get(`/parts/${part.product_code}/price-history`)
      setPriceHistory(response.data)
      setShowPriceHistory(true)
    } catch (err: any) {
      console.error('Failed to load price history:', err)
      setPriceHistory(null)
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      searchParts(searchQuery)
    }, 300)

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  return (
    <div className="space-y-6">
      <div className="bg-white shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Parts Database</h2>
          
          <div className="mb-6">
            <input
              type="text"
              placeholder="Search by product code or name..."
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
              {error}
            </div>
          )}

          {loading && (
            <div className="text-center py-4">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="border border-gray-200 rounded-md">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                <h3 className="text-sm font-medium text-gray-700">Search Results</h3>
              </div>
              <div className="divide-y divide-gray-200">
                {searchResults.map((part) => (
                  <div
                    key={part.product_code}
                    className="px-4 py-3 hover:bg-gray-50"
                  >
                    <div className="flex justify-between items-start">
                      <div 
                        className="flex-1 cursor-pointer"
                        onClick={() => getPartDetails(part.product_code)}
                      >
                        <div className="text-sm font-medium text-gray-900">
                          {part.product_code}
                        </div>
                        <div className="text-sm text-gray-600 mt-1">
                          {part.product_name}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => loadPriceHistory(part)}
                          className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                          title="Show price history"
                        >
                          <BarChart3 className="w-4 h-4" />
                        </button>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          ID {part.id}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedPart && (
        <div className="bg-white shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Part Details: {selectedPart.part.product_code}
            </h3>
            
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Basic Information</h4>
                <dl className="grid grid-cols-1 gap-2">
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Product Code</dt>
                    <dd className="text-sm text-gray-900">{selectedPart.part.product_code}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Product Name</dt>
                    <dd className="text-sm text-gray-900">{selectedPart.part.product_name}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Product ID</dt>
                    <dd className="text-sm text-gray-900">{selectedPart.part.product_id}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Recent Transactions</h4>
                {selectedPart.transactions.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {selectedPart.transactions.map((trans, index) => (
                      <div key={index} className="border border-gray-200 rounded p-3">
                        <div className="text-sm text-gray-900">
                          {trans.request_date_gregorian || 'N/A'}
                        </div>
                        <div className="text-sm text-gray-600">
                          Price: {trans.unit_price || 'N/A'}
                        </div>
                        <div className="text-xs text-gray-500">
                          {trans.latest_request_status || 'N/A'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No transaction history</p>
                )}
              </div>
            </div>

            {selectedPart.hierarchy.length > 0 && (
              <div className="mt-6">
                <h4 className="text-md font-medium text-gray-900 mb-3">Hierarchy Relations</h4>
                <div className="border border-gray-200 rounded p-4">
                  <div className="text-sm text-gray-600">
                    This part has {selectedPart.hierarchy.length} hierarchical relationship(s)
                  </div>
                </div>
              </div>
            )}
          </div>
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
  )
}

export default Parts