
from pydantic import BaseModel, Field
from typing import Optional, Literal


# =====================================
# SUPPORTED WEBSITE LANGUAGES
# =====================================

SupportedLanguage = Literal[
    "English",
    "Telugu",
    "Hindi",
    "Tamil",
    "Kannada",
    "Malayalam",
    "Bengali",
    "Marathi",
    "Gujarati",
    "Punjabi",
    "Odia",
    "Assamese",
    "Urdu"
]


# =====================================
# SHOPKEEPER AUTHENTICATION
# =====================================

class RegisterRequest(BaseModel):
    owner_name: str = Field(min_length=2, max_length=100)
    shop_name: str = Field(min_length=2, max_length=150)
    mobile: str = Field(
        min_length=10,
        max_length=15,
        pattern=r"^(?:\+91)?[6-9]\d{9}$"
    )
    email: Optional[str] = Field(default=None, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: SupportedLanguage = "English"


class LoginRequest(BaseModel):
    # Accepts either mobile number or email
    mobile: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    shop_id: int
    shop_name: str
    owner_name: str
    preferred_language: str


class ShopResponse(BaseModel):
    id: int
    owner_name: str
    shop_name: str
    mobile: str
    email: Optional[str] = None
    preferred_language: str


# =====================================
# SALES
# =====================================

class SaleCreate(BaseModel):
    customer_id: int
    item_id: int
    quantity: float = Field(gt=0)
    amount: float = Field(gt=0)


# =====================================
# PAYMENTS
# =====================================

class PaymentCreate(BaseModel):
    customer_id: int
    amount: float = Field(gt=0)


# =====================================
# CUSTOMER CREDIT
# =====================================

class CreditCreate(BaseModel):
    customer_id: int
    amount: float = Field(gt=0)


# =====================================
# PURCHASES
# =====================================

class PurchaseCreate(BaseModel):
    item_id: int
    quantity: float = Field(gt=0)
    amount: float = Field(gt=0)


# =====================================
# VOICE COMMANDS
# =====================================

class VoiceCommand(BaseModel):
    intent: Literal[
        "add_credit",
        "record_payment",
        "record_sale",
        "record_purchase",
        "check_balance",
        "check_stock",
        "get_summary",
        "correct_last",
        "undo_last"
    ]

    customer_id: Optional[int] = None
    item_id: Optional[int] = None
    quantity: Optional[float] = None
    amount: Optional[float] = None
    confidence: Optional[float] = None


class VoiceUnderstandRequest(BaseModel):
    raw_text: str = Field(min_length=1, max_length=1000)
