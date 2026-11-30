
import os
import base64
from pathlib import Path

import requests
from dotenv import load_dotenv
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).with_name(".env"))

router = APIRouter(prefix="/voice", tags=["Voice"])

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
SARVAM_URL = "https://api.sarvam.ai"


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    language_code: str


def get_api_key():
    if not SARVAM_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Sarvam API key is not configured in backend/.env"
        )
    return SARVAM_API_KEY


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language_code: str = Form("unknown")
):
    api_key = get_api_key()

    audio = await file.read()

    if not audio:
        raise HTTPException(status_code=400, detail="Audio file is empty")

    if len(audio) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio file is too large")

    headers = {
        "api-subscription-key": api_key
    }

    files = {
        "file": (
            file.filename or "recording.webm",
            audio,
            "audio/webm"
        )
    }

    data = {
        "model": "saaras:v4",
        "mode": "transcribe",
        "language_code": language_code or "unknown"
    }

    try:
        response = requests.post(
            f"{SARVAM_URL}/speech-to-text",
            headers=headers,
            files=files,
            data=data,
            timeout=60
        )

        if response.status_code != 200:
            raise HTTPException(
                status_code=response.status_code,
                detail=f"Sarvam transcription failed: {response.text[:500]}"
            )

        return response.json()

    except requests.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail=f"Could not connect to Sarvam: {str(error)}"
        )


@router.post("/speak")
def generate_speech(request: SpeechRequest):
    api_key = get_api_key()

    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json"
    }

    payload = {
        "text": request.text,
        "target_language_code": request.language_code,
        "model": "bulbul:v4-flash",
        "output_audio_codec": "mp3"
    }

    try:
        response = requests.post(
            f"{SARVAM_URL}/text-to-speech",
            headers=headers,
            json=payload,
            timeout=60
        )

        if response.status_code != 200:
            raise HTTPException(
                status_code=response.status_code,
                detail=f"Sarvam speech generation failed: {response.text[:500]}"
            )

        result = response.json()
        audio = result.get("audios", [])

        if not audio:
            raise HTTPException(
                status_code=502,
                detail="Sarvam did not return audio"
            )

        return {
            "audio": audio[0],
            "format": "mp3",
            "language_code": request.language_code
        }

    except requests.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail=f"Could not connect to Sarvam: {str(error)}"
        )

class TranslationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    target_language_code: str


@router.post("/translate")
def translate_text(request: TranslationRequest):
    api_key = get_api_key()

    if request.target_language_code == "en-IN":
        return {"translated_text": request.text}

    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json"
    }

    mayura_languages = {
        "bn-IN", "en-IN", "gu-IN", "hi-IN",
        "kn-IN", "ml-IN", "mr-IN", "od-IN",
        "pa-IN", "ta-IN", "te-IN"
    }

    if request.target_language_code in mayura_languages:
        payload = {
            "input": request.text,
            "source_language_code": "en-IN",
            "target_language_code": request.target_language_code,
            "model": "mayura:v1",
            "mode": "modern-colloquial",
            "output_script": "spoken-form-in-native",
            "numerals_format": "international"
        }
    else:
        payload = {
            "input": request.text,
            "source_language_code": "en-IN",
            "target_language_code": request.target_language_code,
            "model": "sarvam-translate:v1"
        }

    try:
        response = requests.post(
            f"{SARVAM_URL}/translate",
            headers=headers,
            json=payload,
            timeout=60
        )

        if response.status_code != 200:
            raise HTTPException(
                status_code=response.status_code,
                detail=f"Translation failed: {response.text[:500]}"
            )

        return response.json()

    except requests.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail=f"Translation service unavailable: {str(error)}"
        )
