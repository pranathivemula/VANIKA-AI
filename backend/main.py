
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="VANIKA AI",
    description="Your Business. Your Language. Your Voice.",
    version="1.0.0"
)

# Allow our React frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {
        "message": "Welcome to VANIKA AI Backend!",
        "status": "Running successfully"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": "VANIKA AI"
    }
