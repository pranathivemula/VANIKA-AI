
import os
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from jose import jwt, JWTError
from pwdlib import PasswordHash

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from sqlalchemy.exc import IntegrityError

from database import get_db, Shop
from schemas import RegisterRequest, LoginRequest


# =====================================
# CONFIGURATION
# =====================================

load_dotenv()

SECRET_KEY = os.getenv("VANIKA_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError("VANIKA_SECRET_KEY is missing from .env")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

password_hash = PasswordHash.recommended()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# =====================================
# MOBILE NORMALIZATION
# =====================================

def normalize_mobile(mobile: str) -> str:
    mobile = mobile.strip()

    if mobile.startswith("+91"):
        mobile = mobile[3:]

    return mobile


# =====================================
# PASSWORD SECURITY
# =====================================

def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hash.verify(password, hashed_password)


# =====================================
# JWT TOKEN
# =====================================

def create_access_token(shop_id: int) -> str:
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(shop_id),
        "exp": expires
    }

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# =====================================
# CURRENT SHOP AUTHENTICATION
# =====================================

def get_current_shop(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    credentials_error = HTTPException(
        status_code=401,
        detail="Please log in to continue",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        shop_id = int(payload.get("sub"))

    except (JWTError, TypeError, ValueError):
        raise credentials_error

    shop = db.query(Shop).filter(
        Shop.id == shop_id,
        Shop.is_active.is_(True),
        Shop.is_claimed.is_(True)
    ).first()

    if not shop:
        raise credentials_error

    return shop


# =====================================
# SHOP RESPONSE
# =====================================

def shop_details(shop: Shop):
    return {
        "id": shop.id,
        "owner_name": shop.owner_name,
        "shop_name": shop.shop_name,
        "mobile": shop.mobile,
        "email": shop.email,
        "preferred_language": shop.preferred_language
    }


# =====================================
# SHOPKEEPER REGISTRATION
# =====================================

@router.post("/register")
def register(
    data: RegisterRequest,
    db: Session = Depends(get_db)
):
    mobile = normalize_mobile(data.mobile)

    email = (
        data.email.strip().lower()
        if data.email and data.email.strip()
        else None
    )

    existing = db.query(Shop).filter(
        or_(
            Shop.mobile == mobile,
            func.lower(Shop.email) == email if email else False
        )
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Mobile number or email already registered"
        )

    shop = Shop(
        owner_name=data.owner_name.strip(),
        shop_name=data.shop_name.strip(),
        mobile=mobile,
        email=email,
        password_hash=hash_password(data.password),
        preferred_language=data.preferred_language,
        is_claimed=True,
        is_active=True
    )

    try:
        db.add(shop)
        db.commit()
        db.refresh(shop)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Mobile number or email already registered"
        )

    return {
        "message": "Account created successfully",
        "access_token": create_access_token(shop.id),
        "token_type": "bearer",
        "shop": shop_details(shop)
    }


# =====================================
# SHOPKEEPER LOGIN
# =====================================

@router.post("/login")
def login(
    data: LoginRequest,
    db: Session = Depends(get_db)
):
    identifier = data.mobile.strip()

    if "@" in identifier:
        identifier = identifier.lower()
        shop = db.query(Shop).filter(
            func.lower(Shop.email) == identifier
        ).first()

    else:
        identifier = normalize_mobile(identifier)
        shop = db.query(Shop).filter(
            Shop.mobile == identifier
        ).first()

    if not shop or not shop.is_active or not shop.is_claimed:
        raise HTTPException(
            status_code=401,
            detail="Invalid login details"
        )

    if not verify_password(data.password, shop.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid login details"
        )

    return {
        "message": "Login successful",
        "access_token": create_access_token(shop.id),
        "token_type": "bearer",
        "shop": shop_details(shop)
    }
