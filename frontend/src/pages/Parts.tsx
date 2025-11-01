import React, { useState, useEffect } from 'react'
import api from '../services/api'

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

const Parts: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Part[]>([])
  const [selectedPart, setSelectedPart] = useState<PartDetails | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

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
                    className="px-4 py-3 hover:bg-gray-50 cursor-pointer"
                    onClick={() => getPartDetails(part.product_code)}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {part.product_code}
                        </div>
                        <div className="text-sm text-gray-600 mt-1">
                          {part.product_name}
                        </div>
                      </div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        ID {part.id}
                      </span>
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
    </div>
  )
}

export default Parts