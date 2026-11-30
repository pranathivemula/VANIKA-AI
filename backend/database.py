
import sqlite3
import os
from datetime import datetime

from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    JSON,
    Boolean
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship


# =====================================
# DATABASE CONFIGURATION
# =====================================
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./vanika.db"
)


engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


# =====================================
# SHOPKEEPER ACCOUNTS
# =====================================

class Shop(Base):
    __tablename__ = "shops"

    id = Column(Integer, primary_key=True, index=True)

    owner_name = Column(String, nullable=False)
    shop_name = Column(String, nullable=False)

    mobile = Column(String, unique=True, nullable=False)
    email = Column(String, unique=True, nullable=True)

    password_hash = Column(String, nullable=False)

    preferred_language = Column(
        String,
        default="English",
        nullable=False
    )

    is_claimed = Column(Boolean, default=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow)

    customers = relationship("Customer", back_populates="shop")
    items = relationship("Item", back_populates="shop")
    transactions = relationship("Transaction", back_populates="shop")


# =====================================
# CUSTOMERS
# =====================================

class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)

    shop_id = Column(
        Integer,
        ForeignKey("shops.id"),
        nullable=False,
        index=True
    )

    name = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    balance = Column(Float, default=0.0)

    shop = relationship("Shop", back_populates="customers")

    transactions = relationship(
        "Transaction",
        back_populates="customer"
    )


# =====================================
# INVENTORY
# =====================================

class Item(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True, index=True)

    shop_id = Column(
        Integer,
        ForeignKey("shops.id"),
        nullable=False,
        index=True
    )

    name = Column(String, nullable=False)
    aliases = Column(JSON, default=list)
    stock_qty = Column(Float, default=0.0)
    unit = Column(String, default="pieces")
    low_stock_threshold = Column(Float, default=5.0)

    shop = relationship("Shop", back_populates="items")

    transactions = relationship(
        "Transaction",
        back_populates="item"
    )


# =====================================
# TRANSACTIONS
# =====================================

class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)

    shop_id = Column(
        Integer,
        ForeignKey("shops.id"),
        nullable=False,
        index=True
    )

    type = Column(String, nullable=False)

    customer_id = Column(
        Integer,
        ForeignKey("customers.id"),
        nullable=True
    )

    item_id = Column(
        Integer,
        ForeignKey("items.id"),
        nullable=True
    )

    quantity = Column(Float, nullable=True)
    amount = Column(Float, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow)

    shop = relationship("Shop", back_populates="transactions")

    customer = relationship(
        "Customer",
        back_populates="transactions"
    )

    item = relationship(
        "Item",
        back_populates="transactions"
    )


# =====================================
# SAFE DATABASE MIGRATION
# =====================================

def create_tables():

    # Create new tables without deleting existing records.
    Base.metadata.create_all(bind=engine)

    database_path = engine.url.database
    connection = sqlite3.connect(database_path)

    try:
        # Disable foreign key enforcement temporarily
        # because the customers table must be rebuilt.
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.execute("BEGIN IMMEDIATE")

        # ---------------------------------
        # CREATE LEGACY DEMO SHOP
        # ---------------------------------

        legacy = connection.execute(
            "SELECT id FROM shops WHERE mobile = ?",
            ("legacy-demo-account",)
        ).fetchone()

        if legacy:
            legacy_shop_id = legacy[0]

        else:
            cursor = connection.execute(
                """
                INSERT INTO shops (
                    owner_name,
                    shop_name,
                    mobile,
                    email,
                    password_hash,
                    preferred_language,
                    is_claimed,
                    is_active,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "Existing Demo Owner",
                    "VANIKA Demo Shop",
                    "legacy-demo-account",
                    None,
                    "UNCLAIMED_LEGACY_ACCOUNT",
                    "English",
                    0,
                    0,
                    datetime.utcnow().isoformat(sep=" ")
                )
            )

            legacy_shop_id = cursor.lastrowid

        # ---------------------------------
        # ADD SHOP OWNERSHIP COLUMNS
        # ---------------------------------

        for table in ("customers", "items", "transactions"):

            columns = [
                row[1]
                for row in connection.execute(
                    f"PRAGMA table_info({table})"
                ).fetchall()
            ]

            if "shop_id" not in columns:
                connection.execute(
                    f"""
                    ALTER TABLE {table}
                    ADD COLUMN shop_id INTEGER REFERENCES shops(id)
                    """
                )

            # Assign old records to the legacy demo shop.
            connection.execute(
                f"""
                UPDATE {table}
                SET shop_id = ?
                WHERE shop_id IS NULL
                """,
                (legacy_shop_id,)
            )

        # ---------------------------------
        # REBUILD CUSTOMERS TABLE
        # REMOVE GLOBAL PHONE UNIQUENESS
        # ---------------------------------

       
        # ---------------------------------
        # REMOVE GLOBAL PHONE UNIQUENESS
        # ONLY WHEN IT EXISTS
        # ---------------------------------

        unique_phone_index = False

        indexes = connection.execute(
            "PRAGMA index_list(customers)"
        ).fetchall()

        for index in indexes:
            if index[2] == 1:
                index_name = index[1]

                index_columns = [
                    row[2]
                    for row in connection.execute(
                        f'PRAGMA index_info("{index_name}")'
                    ).fetchall()
                ]

                if index_columns == ["phone"]:
                    unique_phone_index = True
                    break

        if unique_phone_index:

            connection.execute("""
                CREATE TABLE customers_new (
                    id INTEGER NOT NULL PRIMARY KEY,
                    shop_id INTEGER NOT NULL REFERENCES shops(id),
                    name VARCHAR NOT NULL,
                    phone VARCHAR,
                    balance FLOAT
                )
            """)

            connection.execute("""
                INSERT INTO customers_new (
                    id, shop_id, name, phone, balance
                )
                SELECT id, shop_id, name, phone, balance
                FROM customers
            """)

            connection.execute("DROP TABLE customers")

            connection.execute(
                "ALTER TABLE customers_new RENAME TO customers"
            )


        # ---------------------------------
        # RECREATE INDEXES
        # ---------------------------------

        connection.execute(
            "CREATE INDEX IF NOT EXISTS ix_customers_id ON customers(id)"
        )

        connection.execute(
            "CREATE INDEX IF NOT EXISTS ix_customers_shop_id ON customers(shop_id)"
        )

        connection.execute(
            "CREATE INDEX IF NOT EXISTS ix_items_shop_id ON items(shop_id)"
        )

        connection.execute(
            "CREATE INDEX IF NOT EXISTS ix_transactions_shop_id ON transactions(shop_id)"
        )

        # ---------------------------------
        # VERIFY FOREIGN KEYS
        # ---------------------------------

        violations = connection.execute(
            "PRAGMA foreign_key_check"
        ).fetchall()

        if violations:
            raise RuntimeError(
                f"Database migration found foreign key problems: {violations}"
            )

        # Commit only after all migration steps succeed.
        connection.commit()

        print("VANIKA AI database migration successful!")
        print("Legacy shop ID:", legacy_shop_id)
        print("Existing records preserved.")
        print("Customer phone numbers can now repeat across shops.")

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.execute("PRAGMA foreign_keys=ON")
        connection.close()


# =====================================
# DATABASE SESSION
# =====================================

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# =====================================
# INITIALIZE DATABASE
# =====================================

create_tables()
