import React, { useState, useEffect } from 'react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js'
import { Bar, Pie } from 'react-chartjs-2'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
)

interface YearlyBuyPrice {
  year: number
  currency_type: string
  total_amount: number
}

interface MonthlyBuy {
  month: string
  total_amount: number
  count: number
}

interface TopRequest {
  request_number: string
  total_amount: number
  item_count: number
}

interface TopItem {
  product_code: string
  product_name: string
  total_amount: number
  quantity: number
  transaction_count: number
}

interface RecentItem {
  product_code: string
  product_name: string
  last_purchase_date: string
  unit_price: number
  quantity: number
  total_amount: number
}

interface AnalyticsSummary {
  total_requests: number
  total_items: number
  monthly_transactions: number
  recent_purchases: number
}

const BIDashboard: React.FC = () => {
  const [yearlyData, setYearlyData] = useState<YearlyBuyPrice[]>([])
  const [monthlyData, setMonthlyData] = useState<MonthlyBuy[]>([])
  const [topRequests, setTopRequests] = useState<TopRequest[]>([])
  const [topItems, setTopItems] = useState<TopItem[]>([])
  const [recentItems, setRecentItems] = useState<RecentItem[]>([])
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [yearlyRes, monthlyRes, topRequestsRes, topItemsRes, recentItemsRes, summaryRes] = await Promise.all([
          fetch('/api/analytics/buy-price-by-year'),
          fetch('/api/analytics/buy-by-month'),
          fetch('/api/analytics/top-requests'),
          fetch('/api/analytics/top-items'),
          fetch('/api/analytics/recent-items'),
          fetch('/api/analytics/summary')
        ])

        const [yearlyData, monthlyData, topRequestsData, topItemsData, recentItemsData, summaryData] = await Promise.all([
          yearlyRes.json(),
          monthlyRes.json(),
          topRequestsRes.json(),
          topItemsRes.json(),
          recentItemsRes.json(),
          summaryRes.json()
        ])

        setYearlyData(yearlyData)
        setMonthlyData(monthlyData)
        
        // Handle new response format for top requests
        if (topRequestsData.top_requests) {
          setTopRequests(topRequestsData.top_requests)
        } else {
          setTopRequests(topRequestsData)
        }
        
        // Handle new response format for top items
        if (topItemsData.top_items) {
          setTopItems(topItemsData.top_items)
        } else {
          setTopItems(topItemsData)
        }
        
        setRecentItems(recentItemsData)
        setSummary(summaryData)
      } catch (error) {
        console.error('Error fetching dashboard data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  // Prepare chart data for yearly buy price by currency type
  const currencyColors: { [key: string]: { bg: string; border: string } } = {
    'ریال': { bg: 'rgba(59, 130, 246, 0.8)', border: 'rgb(59, 130, 246)' }, // Blue
    'یورو': { bg: 'rgba(34, 197, 94, 0.8)', border: 'rgb(34, 197, 94)' }, // Green
    'دلار': { bg: 'rgba(239, 68, 68, 0.8)', border: 'rgb(239, 68, 68)' }, // Red
    'درهم امارات': { bg: 'rgba(147, 51, 234, 0.8)', border: 'rgb(147, 51, 234)' }, // Purple
    'د': { bg: 'rgba(251, 146, 60, 0.8)', border: 'rgb(251, 146, 60)' }, // Orange
    'USD': { bg: 'rgba(239, 68, 68, 0.8)', border: 'rgb(239, 68, 68)' }, // Red (fallback)
    'EUR': { bg: 'rgba(34, 197, 94, 0.8)', border: 'rgb(34, 197, 94)' }, // Green (fallback)
    'IRR': { bg: 'rgba(59, 130, 246, 0.8)', border: 'rgb(59, 130, 246)' }, // Blue (fallback)
    'GBP': { bg: 'rgba(147, 51, 234, 0.8)', border: 'rgb(147, 51, 234)' }, // Purple (fallback)
    'Unknown': { bg: 'rgba(107, 114, 128, 0.8)', border: 'rgb(107, 114, 128)' } // Gray
  }

  const yearlyChartData = {
    labels: [...new Set(yearlyData.map(item => item.year.toString()))].sort(),
    datasets: [...new Set(yearlyData.map(item => item.currency_type))].map(currency => {
      const colors = currencyColors[currency] || currencyColors['Unknown']
      return {
        label: currency,
        data: [...new Set(yearlyData.map(item => item.year.toString()))].sort().map(year => {
          const item = yearlyData.find(d => d.year.toString() === year && d.currency_type === currency)
          return item ? item.total_amount : 0
        }),
        backgroundColor: colors.bg,
        borderColor: colors.border,
        borderWidth: 1,
      }
    })
  }

  // Prepare chart data for monthly buy
  const monthlyChartData = {
    labels: monthlyData.map(item => item.month),
    datasets: [
      {
        label: 'Monthly Purchase Amount',
        data: monthlyData.map(item => item.total_amount),
        backgroundColor: 'rgba(147, 51, 234, 0.8)',
        borderColor: 'rgb(147, 51, 234)',
        borderWidth: 1,
      }
    ]
  }

  // Prepare chart data for top requests
  const topRequestsChartData = {
    labels: topRequests.map(item => item.request_number),
    datasets: [
      {
        label: 'Total Amount',
        data: topRequests.map(item => item.total_amount),
        backgroundColor: 'rgba(251, 146, 60, 0.8)',
        borderColor: 'rgb(251, 146, 60)',
        borderWidth: 1,
      }
    ]
  }

  // Prepare chart data for top items
  const topItemsChartData = {
    labels: topItems.map(item => item.product_name.substring(0, 20) + (item.product_name.length > 20 ? '...' : '')),
    datasets: [
      {
        label: 'Total Amount',
        data: topItems.map(item => item.total_amount),
        backgroundColor: 'rgba(236, 72, 153, 0.8)',
        borderColor: 'rgb(236, 72, 153)',
        borderWidth: 1,
      }
    ]
  }

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: true,
        text: 'Business Intelligence Dashboard',
      },
    },
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">Business Intelligence Dashboard</h1>
          
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-blue-50 p-4 rounded-lg">
              <h3 className="text-sm font-medium text-blue-800">Total Requests</h3>
              <p className="text-2xl font-bold text-blue-900">{summary?.total_requests || 0}</p>
            </div>
            <div className="bg-green-50 p-4 rounded-lg">
              <h3 className="text-sm font-medium text-green-800">Total Items</h3>
              <p className="text-2xl font-bold text-green-900">{summary?.total_items || 0}</p>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg">
              <h3 className="text-sm font-medium text-purple-800">Monthly Transactions</h3>
              <p className="text-2xl font-bold text-purple-900">
                {summary?.monthly_transactions || 0}
              </p>
            </div>
            <div className="bg-orange-50 p-4 rounded-lg">
              <h3 className="text-sm font-medium text-orange-800">Recent Purchases</h3>
              <p className="text-2xl font-bold text-orange-900">{summary?.recent_purchases || 0}</p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Yearly Buy Price by Currency */}
            <div className="bg-white p-6 border border-gray-200 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Buy Price per Year (by Currency Type)</h3>
              <Bar data={yearlyChartData} options={chartOptions} />
            </div>

            {/* Monthly Buy Chart */}
            <div className="bg-white p-6 border border-gray-200 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Buy per Month (Current Year)</h3>
              <Bar data={monthlyChartData} options={chartOptions} />
            </div>

            {/* Top 10 Requests */}
            <div className="bg-white p-6 border border-gray-200 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Top 10 Request Numbers by Amount</h3>
              <Bar data={topRequestsChartData} options={chartOptions} />
            </div>

            {/* Top 10 Items */}
            <div className="bg-white p-6 border border-gray-200 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Top 10 Items by Total Amount</h3>
              <Bar data={topItemsChartData} options={chartOptions} />
            </div>
          </div>

          {/* Recent Items Table */}
          <div className="mt-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Most Recent Items Purchased (Last 10)</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Product Code
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Product Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Last Purchase Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Unit Price
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Quantity
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {recentItems.map((item, index) => (
                    <tr key={index}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.product_code}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.product_name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.last_purchase_date}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        ${item.unit_price.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.quantity}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        ${item.total_amount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default BIDashboard