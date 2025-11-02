package main

import (
	"math"
	"sort"
	"time"

	"gonum.org/v1/gonum/stat"
)

// GoMLPricePredictor implements ML price prediction in pure Go
type GoMLPricePredictor struct {
	data []PriceDataPoint
}

// PriceDataPoint represents a single price data point
type PriceDataPoint struct {
	Date      time.Time
	PriceUSD  float64
	DaysSince float64
}

// NewGoMLPricePredictor creates a new Go ML predictor
func NewGoMLPricePredictor() *GoMLPricePredictor {
	return &GoMLPricePredictor{
		data: make([]PriceDataPoint, 0),
	}
}

// AddData adds historical price data to the predictor
func (p *GoMLPricePredictor) AddData(date string, priceUSD float64) error {
	// Convert YYYY/MM/DD to YYYY-MM-DD format
	normalizedDate := date
	if len(date) == 10 && date[4] == '/' && date[7] == '/' {
		normalizedDate = date[0:4] + "-" + date[5:7] + "-" + date[8:10]
	}
	
	parsedDate, err := time.Parse("2006-01-02", normalizedDate)
	if err != nil {
		return err
	}

	p.data = append(p.data, PriceDataPoint{
		Date:     parsedDate,
		PriceUSD: priceUSD,
	})

	return nil
}

// PrepareData prepares the data for ML analysis
func (p *GoMLPricePredictor) PrepareData() {
	if len(p.data) == 0 {
		return
	}

	// Sort by date
	sort.Slice(p.data, func(i, j int) bool {
		return p.data[i].Date.Before(p.data[j].Date)
	})

	// Calculate days since first date
	firstDate := p.data[0].Date
	for i := range p.data {
		p.data[i].DaysSince = p.data[i].Date.Sub(firstDate).Hours() / 24
	}
}

// Predict generates price predictions using various methods
func (p *GoMLPricePredictor) Predict() (*MLResult, error) {
	if len(p.data) < 3 {
		return nil, nil
	}

	p.PrepareData()

	// Extract features and targets
	days := make([]float64, len(p.data))
	prices := make([]float64, len(p.data))
	for i, point := range p.data {
		days[i] = point.DaysSince
		prices[i] = point.PriceUSD
	}

	// Generate predictions using different methods
	individualPredictions := make(map[string]float64)
	ensemblePredictions := make(map[string]float64)

	// 1. Linear Regression
	linearPred := p.linearRegression(days, prices)
	individualPredictions["Linear Regression"] = linearPred

	// 2. Moving Average
	maPred := p.movingAverage(prices, 3)
	individualPredictions["Moving Average"] = maPred

	// 3. Exponential Smoothing
	esPred := p.exponentialSmoothing(prices, 0.3)
	individualPredictions["Exponential Smoothing"] = esPred

	// 4. Median-based prediction
	medianPred := p.medianPrediction(prices)
	individualPredictions["Median"] = medianPred

	// 5. Weighted Average
	weightedPred := p.weightedAverage(prices)
	individualPredictions["Weighted Average"] = weightedPred

	// 6. Trend-based prediction
	trendPred := p.trendPrediction(days, prices)
	individualPredictions["Trend"] = trendPred

	// Ensemble methods
	ensemblePredictions["Mean"] = p.meanEnsemble(individualPredictions)
	ensemblePredictions["Median"] = p.medianEnsemble(individualPredictions)
	ensemblePredictions["Weighted"] = p.weightedEnsemble(individualPredictions)
	ensemblePredictions["Trimmed Mean"] = p.trimmedMeanEnsemble(individualPredictions)

	latestActualPrice := prices[len(prices)-1]

	return &MLResult{
		IndividualPredictions: individualPredictions,
		EnsemblePredictions:   ensemblePredictions,
		LatestActualPrice:     latestActualPrice,
		PredictionDate:        time.Now().Format("2006-01-02"),
		DataPointsCount:       len(p.data),
	}, nil
}

// MLResult represents the ML prediction results
type MLResult struct {
	IndividualPredictions map[string]float64 `json:"individual_predictions"`
	EnsemblePredictions   map[string]float64 `json:"ensemble_predictions"`
	LatestActualPrice     float64            `json:"latest_actual_price"`
	PredictionDate        string             `json:"prediction_date"`
	DataPointsCount       int                `json:"data_points_count"`
}

// linearRegression performs simple linear regression
func (p *GoMLPricePredictor) linearRegression(x, y []float64) float64 {
	if len(x) < 2 {
		return y[len(y)-1]
	}

	// Simple linear regression: y = mx + b
	meanX := stat.Mean(x, nil)
	meanY := stat.Mean(y, nil)

	var numerator, denominator float64
	for i := range x {
		numerator += (x[i] - meanX) * (y[i] - meanY)
		denominator += (x[i] - meanX) * (x[i] - meanX)
	}

	if denominator == 0 {
		return meanY
	}

	m := numerator / denominator
	b := meanY - m*meanX

	// Predict next value (extrapolate)
	lastX := x[len(x)-1]
	nextX := lastX + (lastX - x[len(x)-2]) // assume same interval
	return m*nextX + b
}

// movingAverage calculates moving average prediction
func (p *GoMLPricePredictor) movingAverage(data []float64, window int) float64 {
	if len(data) < window {
		return stat.Mean(data, nil)
	}

	sum := 0.0
	for i := len(data) - window; i < len(data); i++ {
		sum += data[i]
	}
	return sum / float64(window)
}

// exponentialSmoothing calculates exponential smoothing prediction
func (p *GoMLPricePredictor) exponentialSmoothing(data []float64, alpha float64) float64 {
	if len(data) == 0 {
		return 0
	}

	prediction := data[0]
	for i := 1; i < len(data); i++ {
		prediction = alpha*data[i] + (1-alpha)*prediction
	}
	return prediction
}

// medianPrediction calculates median-based prediction
func (p *GoMLPricePredictor) medianPrediction(data []float64) float64 {
	if len(data) == 0 {
		return 0
	}

	// Use recent median
	recentData := data
	if len(data) > 5 {
		recentData = data[len(data)-5:]
	}

	sorted := make([]float64, len(recentData))
	copy(sorted, recentData)
	sort.Float64s(sorted)
	return stat.Quantile(0.5, stat.Empirical, sorted, nil)
}

// weightedAverage calculates weighted average with more weight to recent data
func (p *GoMLPricePredictor) weightedAverage(data []float64) float64 {
	if len(data) == 0 {
		return 0
	}

	weights := make([]float64, len(data))
	sumWeights := 0.0
	for i := range data {
		weights[i] = float64(i + 1) // Linear weighting
		sumWeights += weights[i]
	}

	sum := 0.0
	for i := range data {
		sum += data[i] * weights[i]
	}
	return sum / sumWeights
}

// trendPrediction calculates trend-based prediction
func (p *GoMLPricePredictor) trendPrediction(x, y []float64) float64 {
	if len(x) < 2 {
		return y[len(y)-1]
	}

	// Calculate simple trend from last few points
	recentPoints := 3
	if len(x) < recentPoints {
		recentPoints = len(x)
	}

	recentX := x[len(x)-recentPoints:]
	recentY := y[len(y)-recentPoints:]

	// Simple linear trend
	meanX := stat.Mean(recentX, nil)
	meanY := stat.Mean(recentY, nil)

	var numerator, denominator float64
	for i := range recentX {
		numerator += (recentX[i] - meanX) * (recentY[i] - meanY)
		denominator += (recentX[i] - meanX) * (recentX[i] - meanX)
	}

	if denominator == 0 {
		return meanY
	}

	m := numerator / denominator
	lastY := y[len(y)-1]
	return lastY + m
}

// Ensemble methods
func (p *GoMLPricePredictor) meanEnsemble(predictions map[string]float64) float64 {
	values := make([]float64, 0, len(predictions))
	for _, v := range predictions {
		values = append(values, v)
	}
	return stat.Mean(values, nil)
}

func (p *GoMLPricePredictor) medianEnsemble(predictions map[string]float64) float64 {
	values := make([]float64, 0, len(predictions))
	for _, v := range predictions {
		values = append(values, v)
	}
	sort.Float64s(values)
	return stat.Quantile(0.5, stat.Empirical, values, nil)
}

func (p *GoMLPricePredictor) weightedEnsemble(predictions map[string]float64) float64 {
	// Give more weight to methods that are likely more accurate
	weights := map[string]float64{
		"Linear Regression":     1.0,
		"Moving Average":        0.8,
		"Exponential Smoothing": 0.9,
		"Median":                1.1, // Median is often robust
		"Weighted Average":      0.9,
		"Trend":                 0.7,
	}

	sum := 0.0
	totalWeight := 0.0
	for method, prediction := range predictions {
		weight := weights[method]
		if weight == 0 {
			weight = 0.8 // Default weight
		}
		sum += prediction * weight
		totalWeight += weight
	}

	if totalWeight == 0 {
		return p.meanEnsemble(predictions)
	}
	return sum / totalWeight
}

func (p *GoMLPricePredictor) trimmedMeanEnsemble(predictions map[string]float64) float64 {
	values := make([]float64, 0, len(predictions))
	for _, v := range predictions {
		values = append(values, v)
	}
	sort.Float64s(values)

	// Trim 20% from both ends (10% from each end)
	trim := int(math.Ceil(float64(len(values)) * 0.1))
	if trim*2 >= len(values) {
		return stat.Mean(values, nil)
	}

	trimmed := values[trim : len(values)-trim]
	return stat.Mean(trimmed, nil)
}