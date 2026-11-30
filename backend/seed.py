
from database import SessionLocal, Customer, Item, create_tables

# Create database tables
create_tables()

db = SessionLocal()

# Sample customers
customers = [
    Customer(name="Ravi Kumar", phone="9000000001", balance=2500),
    Customer(name="Sita Devi", phone="9000000002", balance=1200),
    Customer(name="Arjun Reddy", phone="9000000003", balance=0),
    Customer(name="Lakshmi", phone="9000000004", balance=3500),
    Customer(name="Rahul Sharma", phone="9000000005", balance=800),
    Customer(name="Priya", phone="9000000006", balance=0),
]

# Sample products
items = [
    Item(name="Rice", aliases=["Biyyam", "Chawal"], stock_qty=100, unit="kg", low_stock_threshold=20),
    Item(name="Cooking Oil", aliases=["Oil", "Nune"], stock_qty=50, unit="litres", low_stock_threshold=10),
    Item(name="Sugar", aliases=["Chakkera"], stock_qty=75, unit="kg", low_stock_threshold=15),
    Item(name="Wheat Flour", aliases=["Atta"], stock_qty=60, unit="kg", low_stock_threshold=10),
    Item(name="Milk", aliases=["Paalu"], stock_qty=40, unit="litres", low_stock_threshold=10),
    Item(name="Tea Powder", aliases=["Tea"], stock_qty=30, unit="packets", low_stock_threshold=5),
    Item(name="Biscuits", aliases=["Biscuit"], stock_qty=80, unit="packets", low_stock_threshold=15),
    Item(name="Soap", aliases=["Bath Soap"], stock_qty=45, unit="pieces", low_stock_threshold=10),
    Item(name="Salt", aliases=["Uppu"], stock_qty=90, unit="kg", low_stock_threshold=20),
    Item(name="Dal", aliases=["Pappu"], stock_qty=55, unit="kg", low_stock_threshold=10),
]

try:
    # Avoid adding duplicate sample data
    if db.query(Customer).count() == 0:
        db.add_all(customers)

    if db.query(Item).count() == 0:
        db.add_all(items)

    db.commit()

    print("VANIKA AI sample data added successfully!")
    print("Customers:", db.query(Customer).count())
    print("Products:", db.query(Item).count())

except Exception as error:
    db.rollback()
    print("Error adding sample data:", error)

finally:
    db.close()
