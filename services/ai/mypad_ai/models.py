from datetime import date as Date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
Currency = Literal['INR','USD','EUR','JPY']
PRECISION = {'INR':2,'USD':2,'EUR':2,'JPY':0}
CATEGORIES = {'Food','Travel','Transportation','Shopping','Bills','Health','Education','Entertainment','Subscriptions','Personal','Others'}
class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
class Source(StrictModel):
    page: int = Field(ge=1, le=10000)
    excerpt: str = Field(min_length=1,max_length=600)
class DocumentResult(StrictModel):
    answer: str = Field(min_length=1,max_length=20000)
    sources: list[Source] = Field(default_factory=list,max_length=20)
    warnings: list[str] = Field(default_factory=list,max_length=12)
class LineItem(StrictModel):
    description: str = Field(min_length=1,max_length=200)
    amount: str = Field(pattern=r'^\d+(?:\.\d{1,2})?$',max_length=22)
class ReceiptResult(StrictModel):
    merchant: str = Field(default='',max_length=200)
    date: Date | None = None
    currency: Currency
    amount: str = Field(pattern=r'^\d+(?:\.\d{1,2})?$',max_length=22)
    category: str = 'Others'
    lineItems: list[LineItem] = Field(default_factory=list,max_length=100)
    warnings: list[str] = Field(default_factory=list,max_length=12)
    @field_validator('category')
    @classmethod
    def known_category(cls,value):
        return value if value in CATEGORIES else 'Others'
    @model_validator(mode='after')
    def exact_amount(self):
        for text in [self.amount, *(item.amount for item in self.lineItems)]:
            value = Decimal(text)
            if value <= 0 or value * (10 ** PRECISION[self.currency]) > Decimal('999999999999999999'):
                raise ValueError('Receipt amount is outside the supported positive range')
            if -value.as_tuple().exponent > PRECISION[self.currency]:
                raise ValueError('Receipt precision does not match currency')
        return self
class FinanceTransaction(StrictModel):
    date: Date
    title: str = Field(min_length=1,max_length=200)
    category: str = Field(max_length=80)
    type: Literal['expense','income']
    amountMinor: str = Field(pattern=r'^[1-9]\d{0,17}$')
class FinanceRequest(StrictModel):
    asOfDate: Date | None = None
    currency: Currency
    transactions: list[FinanceTransaction] = Field(min_length=1,max_length=2000)
class Forecast(StrictModel):
    amountMinor: str = Field(pattern=r'^\d+$')
    days: int = 30
    method: str
class Anomaly(StrictModel):
    date: Date
    title: str
    amountMinor: str
    reason: str
class FinanceResult(StrictModel):
    answer: str
    forecast: Forecast | None
    anomalies: list[Anomaly]
    warnings: list[str]
class Transcript(StrictModel):
    text: str = Field(min_length=1,max_length=20000)
