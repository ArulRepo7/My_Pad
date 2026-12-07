from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from .models import Anomaly, FinanceRequest, Forecast, PRECISION

def exact_median(values):
    values = sorted(Decimal(value) for value in values)
    middle = len(values) // 2
    return values[middle] if len(values) % 2 else (values[middle-1] + values[middle]) / 2

def analyze(request: FinanceRequest, today: date | None = None):
    today = today or request.asOfDate or date.today()
    warnings = ['Projections describe historical spending, not financial advice or a guarantee.']
    rows = [row for row in request.transactions if row.date <= today]
    if len(rows) < len(request.transactions):
        warnings.append('Future-dated transactions were excluded from historical metrics.')
    expenses = [row for row in rows if row.type == 'expense']
    income = sum((int(row.amountMinor) for row in rows if row.type == 'income'),0)
    spent = sum((int(row.amountMinor) for row in expenses),0)
    categories = defaultdict(int)
    for row in expenses:
        categories[row.category] += int(row.amountMinor)
    earliest = min((row.date for row in rows),default=today)
    observed_days = (today-earliest).days+1
    forecast = None
    if observed_days >= 14 and len(expenses) >= 5:
        projected = (Decimal(spent)*30/observed_days).quantize(Decimal(1),rounding=ROUND_HALF_UP)
        forecast = Forecast(amountMinor=str(projected),days=30,method=f'Historical daily mean across {observed_days} calendar days, including zero-spend days; assumes complete supplied history.')
    else:
        warnings.append('At least 14 calendar days and five expenses are required for a spending projection.')
    anomalies = []
    if len(expenses) >= 5:
        amounts = [Decimal(row.amountMinor) for row in expenses]
        center = exact_median(amounts)
        deviation = exact_median([abs(value-center) for value in amounts])
        threshold = max(center*3,center+deviation*6)
        for row in sorted(expenses,key=lambda item:int(item.amountMinor),reverse=True):
            if Decimal(row.amountMinor) > threshold:
                anomalies.append(Anomaly(date=row.date,title=row.title,amountMinor=row.amountMinor,reason='Larger than three times the median and the robust deviation threshold in the supplied history; may be an ordinary one-off purchase.'))
        anomalies = anomalies[:10]
    metrics = {'currency':request.currency,'minorUnitPrecision':PRECISION[request.currency],'incomeMinor':str(income),'expenseMinor':str(spent),'netMinor':str(income-spent),'observedDays':observed_days,'transactionCount':len(rows),'categoryExpensesMinor':{key:str(value) for key,value in sorted(categories.items())},'forecast':forecast.model_dump() if forecast else None,'anomalies':[item.model_dump(mode='json') for item in anomalies]}
    return metrics,forecast,anomalies,warnings
