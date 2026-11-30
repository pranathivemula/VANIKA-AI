import json
import requests
from datetime import datetime
from typing import Optional, List
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from voice import router as voice_router, get_api_key
from auth import router as auth_router, get_current_shop
from database import get_db, Customer, Item, Transaction
from schemas import SaleCreate, PaymentCreate, CreditCreate, PurchaseCreate, VoiceUnderstandRequest

app = FastAPI(title="VANIKA AI", description="Your Business. Your Language. Your Voice.", version="2.0.0")
app.include_router(auth_router)
app.include_router(voice_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CustomerInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)

class ItemInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    aliases: List[str] = Field(default_factory=list)
    stock_qty: float = Field(default=0, ge=0)
    unit: str = Field(default="pieces", min_length=1, max_length=30)
    low_stock_threshold: float = Field(default=5, ge=0)

def customer_dict(c):
    return {"id": c.id, "name": c.name, "phone": c.phone, "balance": c.balance}

def item_dict(i):
    return {"id": i.id, "name": i.name, "aliases": i.aliases or [], "stock_qty": i.stock_qty,
            "unit": i.unit, "low_stock_threshold": i.low_stock_threshold}

@app.get("/")
def home():
    return {"message": "Welcome to VANIKA AI", "status": "Running successfully"}

@app.get("/health")
def health_check():
    return {"status": "healthy", "project": "VANIKA AI"}

@app.get("/customers")
def get_customers(db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    return [customer_dict(c) for c in db.query(Customer).filter(Customer.shop_id == current_shop.id).order_by(Customer.name).all()]

@app.post("/customers")
def create_customer(data: CustomerInput, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = Customer(shop_id=current_shop.id, name=data.name.strip(), phone=(data.phone or "").strip() or None, balance=0)
    db.add(c); db.commit(); db.refresh(c)
    return customer_dict(c)

@app.patch("/customers/{customer_id}")
def update_customer(customer_id: int, data: CustomerInput, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = db.query(Customer).filter(Customer.id == customer_id, Customer.shop_id == current_shop.id).first()
    if not c: raise HTTPException(404, "Customer not found")
    c.name = data.name.strip(); c.phone = (data.phone or "").strip() or None
    db.commit(); db.refresh(c)
    return customer_dict(c)

@app.delete("/customers/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = db.query(Customer).filter(Customer.id == customer_id, Customer.shop_id == current_shop.id).first()
    if not c: raise HTTPException(404, "Customer not found")
    if db.query(Transaction).filter(Transaction.customer_id == customer_id, Transaction.shop_id == current_shop.id).first():
        raise HTTPException(409, "This customer has transaction history and cannot be deleted.")
    db.delete(c); db.commit()
    return {"message": "Customer deleted"}

@app.get("/items")
def get_items(db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    return [item_dict(i) for i in db.query(Item).filter(Item.shop_id == current_shop.id).order_by(Item.name).all()]

@app.post("/items")
def create_item(data: ItemInput, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    i = Item(shop_id=current_shop.id, name=data.name.strip(), aliases=[x.strip() for x in data.aliases if x.strip()],
             stock_qty=data.stock_qty, unit=data.unit.strip(), low_stock_threshold=data.low_stock_threshold)
    db.add(i); db.commit(); db.refresh(i)
    return item_dict(i)

@app.patch("/items/{item_id}")
def update_item(item_id: int, data: ItemInput, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    i = db.query(Item).filter(Item.id == item_id, Item.shop_id == current_shop.id).first()
    if not i: raise HTTPException(404, "Product not found")
    i.name = data.name.strip(); i.aliases = [x.strip() for x in data.aliases if x.strip()]
    i.stock_qty = data.stock_qty; i.unit = data.unit.strip(); i.low_stock_threshold = data.low_stock_threshold
    db.commit(); db.refresh(i)
    return item_dict(i)

@app.delete("/items/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    i = db.query(Item).filter(Item.id == item_id, Item.shop_id == current_shop.id).first()
    if not i: raise HTTPException(404, "Product not found")
    if db.query(Transaction).filter(Transaction.item_id == item_id, Transaction.shop_id == current_shop.id).first():
        raise HTTPException(409, "This product has transaction history and cannot be deleted.")
    db.delete(i); db.commit()
    return {"message": "Product deleted"}

@app.get("/transactions")
def get_transactions(db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    rows = db.query(Transaction).filter(Transaction.shop_id == current_shop.id).order_by(Transaction.created_at.desc()).all()
    return [{"id": t.id, "type": t.type, "customer_id": t.customer_id, "item_id": t.item_id,
             "quantity": t.quantity, "amount": t.amount, "created_at": t.created_at} for t in rows]

@app.get("/summary")
def get_summary(db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    return {"total_customers": db.query(Customer).filter(Customer.shop_id == current_shop.id).count(),
            "total_products": db.query(Item).filter(Item.shop_id == current_shop.id).count(),
            "total_transactions": db.query(Transaction).filter(Transaction.shop_id == current_shop.id).count()}

@app.post("/sales")
def record_sale(data: SaleCreate, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    customer = db.query(Customer).filter(Customer.id == data.customer_id, Customer.shop_id == current_shop.id).first()
    item = db.query(Item).filter(Item.id == data.item_id, Item.shop_id == current_shop.id).first()
    if not customer: raise HTTPException(404, "Customer not found")
    if not item: raise HTTPException(404, "Product not found")
    if item.stock_qty < data.quantity: raise HTTPException(400, "Insufficient stock")
    try:
        item.stock_qty -= data.quantity
        customer.balance += data.amount
        tx = Transaction(type="sale", customer_id=customer.id, item_id=item.id, quantity=data.quantity, amount=data.amount, shop_id=current_shop.id)
        db.add(tx); db.commit(); db.refresh(tx)
        return {"message": "Sale recorded", "transaction_id": tx.id, "remaining_stock": item.stock_qty, "customer_balance": customer.balance}
    except Exception:
        db.rollback(); raise HTTPException(500, "Could not record sale")

@app.post("/payments")
def record_payment(data: PaymentCreate, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = db.query(Customer).filter(Customer.id == data.customer_id, Customer.shop_id == current_shop.id).first()
    if not c: raise HTTPException(404, "Customer not found")
    if data.amount > c.balance: raise HTTPException(400, "Payment cannot exceed customer outstanding balance")
    try:
        c.balance -= data.amount
        tx = Transaction(type="payment", customer_id=c.id, amount=data.amount, shop_id=current_shop.id)
        db.add(tx); db.commit(); db.refresh(tx)
        return {"message": "Payment recorded", "remaining_balance": c.balance}
    except Exception:
        db.rollback(); raise HTTPException(500, "Could not record payment")

@app.post("/credit")
def add_credit(data: CreditCreate, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = db.query(Customer).filter(Customer.id == data.customer_id, Customer.shop_id == current_shop.id).first()
    if not c: raise HTTPException(404, "Customer not found")
    try:
        c.balance += data.amount
        tx = Transaction(type="credit", customer_id=c.id, amount=data.amount, shop_id=current_shop.id)
        db.add(tx); db.commit(); db.refresh(tx)
        return {"message": "Credit added", "new_balance": c.balance}
    except Exception:
        db.rollback(); raise HTTPException(500, "Could not add credit")

@app.post("/purchases")
def record_purchase(data: PurchaseCreate, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    i = db.query(Item).filter(Item.id == data.item_id, Item.shop_id == current_shop.id).first()
    if not i: raise HTTPException(404, "Product not found")
    try:
        i.stock_qty += data.quantity
        tx = Transaction(type="purchase", item_id=i.id, quantity=data.quantity, amount=data.amount, shop_id=current_shop.id)
        db.add(tx); db.commit(); db.refresh(tx)
        return {"message": "Purchase recorded", "new_stock": i.stock_qty}
    except Exception:
        db.rollback(); raise HTTPException(500, "Could not record purchase")

@app.get("/customers/{customer_id}/balance")
def check_balance(customer_id: int, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    c = db.query(Customer).filter(Customer.id == customer_id, Customer.shop_id == current_shop.id).first()
    if not c: raise HTTPException(404, "Customer not found")
    return {"customer_id": c.id, "customer_name": c.name, "balance": c.balance}

@app.get("/items/{item_id}/stock")
def check_stock(item_id: int, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    i = db.query(Item).filter(Item.id == item_id, Item.shop_id == current_shop.id).first()
    if not i: raise HTTPException(404, "Product not found")
    return {"product": i.name, "stock_quantity": i.stock_qty, "unit": i.unit, "low_stock": i.stock_qty <= i.low_stock_threshold}

@app.post("/voice/understand")
def understand_voice_command(request: VoiceUnderstandRequest, db: Session = Depends(get_db), current_shop=Depends(get_current_shop)):
    api_key = get_api_key()
    customers = db.query(Customer).filter(Customer.shop_id == current_shop.id).all()
    items = db.query(Item).filter(Item.shop_id == current_shop.id).all()
    customer_list = [{"id": c.id, "name": c.name} for c in customers]
    item_list = [{"id": i.id, "name": i.name, "aliases": i.aliases or []} for i in items]
    allowed = ["add_credit", "record_payment", "record_sale", "record_purchase", "check_balance", "check_stock", "get_summary", "correct_last", "undo_last"]
    system_prompt = """You are VANIKA AI, a multilingual shop bookkeeping assistant. Understand the spoken_text in any language.
Choose exactly one intent from: add_credit, record_payment, record_sale, record_purchase, check_balance, check_stock, get_summary, correct_last, undo_last.
Distinguish checking an existing balance from adding debt, receiving payment from making a sale, and buying stock from selling stock.
Match customers/products ONLY from supplied lists. Return IDs only from those lists. Never invent values or IDs.
For check_stock use scope low when the user asks for low stock or out-of-stock products, all for all products, specific for one product, none if unclear.
Extract quantity and amount only if explicitly stated; otherwise null. Never save anything.
Return ONLY JSON with keys: intent, scope, customer_id, item_id, quantity, amount, confidence, needs_clarification, clarification."""
    payload = {"model": "sarvam-105b-conversations", "messages": [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": json.dumps({"spoken_text": request.raw_text, "customers": customer_list, "items": item_list}, ensure_ascii=False)}
    ], "temperature": 0.1, "max_tokens": 300, "response_format": {"type": "json_object"}}
    try:
        response = requests.post("https://api.sarvam.ai/v1/chat/completions",
            headers={"api-subscription-key": api_key, "Content-Type": "application/json"}, json=payload, timeout=60)
        if response.status_code != 200: raise HTTPException(502, f"Sarvam AI error: {response.text[:300]}")
        ai = json.loads(response.json()["choices"][0]["message"]["content"])
    except requests.RequestException as e: raise HTTPException(502, f"Could not connect to Sarvam AI: {e}")
    except (KeyError, IndexError, TypeError, ValueError): raise HTTPException(502, "Sarvam AI returned an invalid response.")
    intent = ai.get("intent")
    if intent not in allowed: raise HTTPException(502, "AI returned an unsupported command.")
    scope = ai.get("scope", "none")
    if scope not in ["all", "specific", "none"]: scope = "none"
    cid, iid = ai.get("customer_id"), ai.get("item_id")
    if cid is not None and not db.query(Customer).filter(Customer.id == cid, Customer.shop_id == current_shop.id).first(): cid = None; ai["needs_clarification"] = True
    if iid is not None and not db.query(Item).filter(Item.id == iid, Item.shop_id == current_shop.id).first(): iid = None; ai["needs_clarification"] = True
    if intent == "check_stock" and scope == "specific" and iid is None: ai["needs_clarification"] = True
    quantity, amount = ai.get("quantity"), ai.get("amount")
    if isinstance(quantity, bool) or not isinstance(quantity, (int, float)) or quantity <= 0: quantity = None
    if isinstance(amount, bool) or not isinstance(amount, (int, float)) or amount <= 0: amount = None
    return {"intent": intent, "scope": scope, "customer_id": cid, "item_id": iid, "quantity": quantity, "amount": amount,
            "confidence": ai.get("confidence", 0), "needs_clarification": ai.get("needs_clarification", False), "clarification": ai.get("clarification")}
