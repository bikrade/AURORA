targetScope = 'resourceGroup'

@secure()
param alertContact string
param monthStart string
param periodEnd string

var thresholds = {
  Actual50: { threshold: 50, type: 'Actual' }
  Actual80: { threshold: 80, type: 'Actual' }
  Actual100: { threshold: 100, type: 'Actual' }
  Forecast100: { threshold: 100, type: 'Forecasted' }
}

resource budget 'Microsoft.Consumption/budgets@2024-08-01' = {
  name: 'aurora-connected-monthly'
  properties: {
    amount: 500
    category: 'Cost'
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: monthStart
      endDate: periodEnd
    }
    notifications: toObject(items(thresholds), item => item.key, item => {
      enabled: true
      operator: 'GreaterThanOrEqualTo'
      threshold: item.value.threshold
      thresholdType: item.value.type
      contactEmails: [alertContact]
    })
  }
}

output budgetId string = budget.id
