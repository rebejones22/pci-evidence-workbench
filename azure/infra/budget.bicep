targetScope = 'resourceGroup'

@minValue(1)
param monthlyAmount int = 50
param startDate string = utcNow('yyyy-MM-01T00:00:00Z')
param endDate string = dateTimeAdd(startDate, 'P3M')

// Warning only; amounts use the subscription's billing currency.
resource budget 'Microsoft.Consumption/budgets@2024-08-01' = {
  name: 'pci-capstone-monthly-alert'
  properties: {
    amount: monthlyAmount
    category: 'Cost'
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
      endDate: endDate
    }
    notifications: {
      actualHalf: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 50
        thresholdType: 'Actual'
        contactRoles: ['Owner']
        contactEmails: []
      }
      actualEighty: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactRoles: ['Owner']
        contactEmails: []
      }
      actualFull: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Actual'
        contactRoles: ['Owner']
        contactEmails: []
      }
    }
  }
}
