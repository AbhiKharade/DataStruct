import os
import shutil
import tempfile
from itertools import islice
from typing import Optional
from fastapi import FastAPI, File, UploadFile, Form, HTTPException, BackgroundTasks, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, text
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Dict, Any
import hashlib
import uuid
from schemas import TelemetryEvent
from loop2_memory import DynamicCorrectionMemory
from loop3_dataset_pipeline import TelemetryLogger
import pandas as pd
import docx
import fitz  # PyMuPDF
import json
import random
import time
import base64
import io
import smtplib
import threading
import urllib.request
import urllib.error
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
import subprocess

# In-memory stores for OTPs & Demo IP tracking
otp_store = {}
reset_otp_store = {}
demo_used_ips = set()
email_delivery_status = {"provider": "unconfigured", "last_error": None, "last_sent_at": None}

class SendOTPRequest(BaseModel):
    email: str

class VerifyOTPRequest(BaseModel):
    email: str
    otp: str

class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str

class CorrectionRequest(BaseModel):
    original_input: str
    bad_output: Dict[str, Any]
    corrected_output: Dict[str, Any]
    failure_reason: str

# Load .env once at startup
from dotenv import load_dotenv
env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../.env'))
load_dotenv(dotenv_path=env_path)
print(f"Loaded DATABASE_URL from .env: {'DATABASE_URL' in os.environ}")

import models
import database
from auth_routes import router as auth_router, get_password_hash, known_registered_emails
from history_routes import router as history_router

app = FastAPI()

raw_api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("VITE_GEMINI_API_KEY")
api_key = raw_api_key.strip() if raw_api_key else None
memory = DynamicCorrectionMemory(api_key=api_key) if api_key else None

# Create tables if they don't exist (retry briefly for transient DNS/network blips on reload)
for _attempt in range(3):
    try:
        models.Base.metadata.create_all(bind=database.engine)
        try:
            with database.engine.begin() as _conn:
                _conn.execute(text("ALTER TABLE extraction_history ADD COLUMN IF NOT EXISTS source_name VARCHAR"))
        except Exception as _mig_err:
            print(f"Note: source_name column migration check: {_mig_err}")
        with database.SessionLocal() as _db:
            known_registered_emails.update(
                row[0].strip().lower() for row in _db.query(models.User.email).all() if row[0]
            )
            demo_used_ips.update(
                row[0].strip() for row in _db.query(models.DemoUsage.ip_address).all() if row[0]
            )
        break
    except Exception as _db_err:
        print(f"Warning: DB table initialization attempt {_attempt + 1} failed: {_db_err}")
        time.sleep(1)

app.include_router(auth_router)
app.include_router(history_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print(f"Unhandled server error on {request.url.path}: {exc}")
    return JSONResponse(
        status_code=500,
        content={"status": "error", "message": "Temporary server or database error. Please try again."},
    )

@app.api_route("/", methods=["GET", "HEAD"])
@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    return {"status": "ok"}

def _get_email_config():
    brevo_key = (os.environ.get("BREVO_API_KEY") or "").strip()
    resend_key = (os.environ.get("RESEND_API_KEY") or "").strip()
    webhook_url = (os.environ.get("EMAIL_WEBHOOK_URL") or "").strip()
    sender_email = (os.environ.get("SMTP_EMAIL") or os.environ.get("EMAIL_FROM") or "").strip()
    sender_password = (os.environ.get("SMTP_PASSWORD") or "").strip()
    smtp_host = (os.environ.get("SMTP_HOST") or "smtp.gmail.com").strip()
    default_port = 465 if smtp_host == "smtp.gmail.com" else 587
    smtp_port = int(os.environ.get("SMTP_PORT", default_port))

    if brevo_key and sender_email:
        provider = "brevo_http"
    elif webhook_url:
        provider = "webhook_http"
    elif resend_key:
        provider = "resend_http"
    elif sender_email and sender_password:
        provider = "smtp"
    else:
        provider = "mock"

    return {
        "provider": provider,
        "brevo_key": brevo_key,
        "resend_key": resend_key,
        "webhook_url": webhook_url,
        "sender_email": sender_email,
        "sender_password": sender_password,
        "smtp_host": smtp_host,
        "smtp_port": smtp_port,
    }

@app.get("/auth/email-status")
async def get_email_status():
    cfg = _get_email_config()
    return {
        "provider": cfg["provider"],
        "configured": cfg["provider"] != "mock",
        "on_render": bool(os.environ.get("RENDER")),
        "last_error": email_delivery_status["last_error"],
        "last_sent_at": email_delivery_status["last_sent_at"],
    }

def _post_json_https(url: str, payload: dict, headers: dict, timeout: int = 12):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json", **headers},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read().decode("utf-8", errors="ignore")

def _send_otp_email(
    recipient_email: str,
    otp: str,
    cfg: dict,
    subject: str = 'DataStruct Verification Code',
    body_prefix: str = 'Your DataStruct Verification Code is'
):
    provider = cfg["provider"]
    body_text = f"{body_prefix}: {otp}\n\nThis code will expire in 10 minutes."
    try:
        if provider == "brevo_http":
            status_code, resp_text = _post_json_https(
                "https://api.brevo.com/v3/smtp/email",
                {
                    "sender": {"name": "DataStruct", "email": cfg["sender_email"]},
                    "to": [{"email": recipient_email}],
                    "subject": subject,
                    "textContent": body_text,
                },
                headers={"api-key": cfg["brevo_key"]},
            )
            print(f"Brevo OTP email sent to {recipient_email} (status {status_code})")
        elif provider == "webhook_http":
            status_code, resp_text = _post_json_https(
                cfg["webhook_url"],
                {"to": recipient_email, "subject": subject, "body": body_text, "otp": otp},
                headers={},
            )
            print(f"Webhook OTP email sent to {recipient_email} (status {status_code})")
        elif provider == "resend_http":
            from_addr = cfg["sender_email"] or "DataStruct <onboarding@resend.dev>"
            status_code, resp_text = _post_json_https(
                "https://api.resend.com/emails",
                {"from": from_addr, "to": [recipient_email], "subject": subject, "text": body_text},
                headers={"Authorization": f"Bearer {cfg['resend_key']}"},
            )
            print(f"Resend OTP email sent to {recipient_email} (status {status_code})")
        else:
            msg = MIMEText(body_text)
            msg['Subject'] = subject
            msg['From'] = formataddr(("DataStruct", cfg["sender_email"]))
            msg['To'] = recipient_email
            msg['Date'] = formatdate(localtime=True)
            msg['Message-ID'] = make_msgid()

            if cfg["smtp_port"] == 465:
                with smtplib.SMTP_SSL(cfg["smtp_host"], cfg["smtp_port"], timeout=15) as server:
                    server.login(cfg["sender_email"], cfg["sender_password"])
                    server.send_message(msg)
            else:
                with smtplib.SMTP(cfg["smtp_host"], cfg["smtp_port"], timeout=15) as server:
                    server.starttls()
                    server.login(cfg["sender_email"], cfg["sender_password"])
                    server.send_message(msg)
            print(f"Successfully sent OTP email to {recipient_email}")

        email_delivery_status["provider"] = provider
        email_delivery_status["last_error"] = None
        email_delivery_status["last_sent_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        err_msg = f"{provider} HTTP {e.code}: {err_body[:300]}"
        email_delivery_status["provider"] = provider
        email_delivery_status["last_error"] = err_msg
        print(f"Error sending email to {recipient_email}: {err_msg}")
    except Exception as e:
        err_msg = f"{provider} failed: {e}"
        email_delivery_status["provider"] = provider
        email_delivery_status["last_error"] = err_msg
        print(f"Error sending email to {recipient_email}: {err_msg}")

def _dispatch_otp(
    email_key: str,
    store: dict,
    bg_tasks: BackgroundTasks,
    subject: str = 'DataStruct Verification Code',
    body_prefix: str = 'Your DataStruct Verification Code is'
):
    cfg = _get_email_config()
    if cfg["provider"] == "mock" and os.environ.get("RENDER"):
        email_delivery_status["provider"] = "mock"
        email_delivery_status["last_error"] = "No email credentials configured on Render."
        return False, "Email service is not configured on the server. Add BREVO_API_KEY + SMTP_EMAIL (or EMAIL_WEBHOOK_URL) in Render Environment."

    otp = f"{random.randint(0, 999999):06d}"
    store[email_key] = {"otp": otp, "expires": time.time() + 600}

    if cfg["provider"] != "mock":
        threading.Thread(
            target=_send_otp_email,
            args=(email_key, otp, cfg, subject, body_prefix),
            daemon=True,
        ).start()
    else:
        print(f"\n=========================================")
        print(f"MOCK EMAIL ({subject}) SENT TO: {email_key}")
        print(f"OTP CODE: {otp}")
        print(f"=========================================\n")
    return True, None

def _consume_otp(email_key: str, otp_value: str, store: dict, missing_msg: str):
    record = store.get(email_key)
    if not record:
        return False, missing_msg
    if time.time() > record["expires"]:
        del store[email_key]
        return False, "OTP expired."
    if record["otp"] != otp_value.strip():
        return False, "Invalid OTP."
    del store[email_key]
    return True, None

async def _email_exists(email_key: str, db: Session) -> bool:
    if email_key in known_registered_emails:
        return True

    def _query_email():
        try:
            return db.query(models.User).filter(func.lower(models.User.email) == email_key).first()
        except Exception:
            db.rollback()
            return db.query(models.User).filter(func.lower(models.User.email) == email_key).first()

    existing_user = await run_in_threadpool(_query_email)
    if existing_user:
        known_registered_emails.add(email_key)
        return True
    return False

@app.post("/auth/send-otp")
async def send_otp(req: SendOTPRequest, bg_tasks: BackgroundTasks, db: Session = Depends(database.get_db)):
    email_key = req.email.strip().lower()

    if await _email_exists(email_key, db):
        return {"status": "error", "message": "Email already registered. Please log in instead."}

    ok, err = _dispatch_otp(email_key, otp_store, bg_tasks)
    if not ok:
        return {"status": "error", "message": err}
    return {"status": "success", "message": "OTP sent successfully."}

@app.post("/auth/verify-otp")
async def verify_otp(req: VerifyOTPRequest):
    email_key = req.email.strip().lower()
    ok, err_msg = _consume_otp(email_key, req.otp, otp_store, "No OTP found for this email.")
    if not ok:
        return {"status": "error", "message": err_msg}
    return {"status": "success", "message": "OTP verified successfully."}

@app.post("/auth/forgot-password/send-otp")
async def forgot_password_send_otp(req: SendOTPRequest, bg_tasks: BackgroundTasks, db: Session = Depends(database.get_db)):
    email_key = req.email.strip().lower()

    if not await _email_exists(email_key, db):
        return {"status": "error", "message": "No account found with this email."}

    ok, err = _dispatch_otp(
        email_key,
        reset_otp_store,
        bg_tasks,
        subject='DataStruct Password Reset Code',
        body_prefix='Your DataStruct Password Reset Code is'
    )
    if not ok:
        return {"status": "error", "message": err}
    return {"status": "success", "message": "Password reset OTP sent to your email."}

@app.post("/auth/forgot-password/reset")
async def forgot_password_reset(req: ResetPasswordRequest, db: Session = Depends(database.get_db)):
    email_key = req.email.strip().lower()
    if not req.new_password or len(req.new_password) < 4:
        return {"status": "error", "message": "Password must be at least 4 characters."}

    record = reset_otp_store.get(email_key)
    if not record:
        return {"status": "error", "message": "No reset OTP found for this email."}
    if time.time() > record["expires"]:
        del reset_otp_store[email_key]
        return {"status": "error", "message": "OTP expired."}
    if record["otp"] != req.otp.strip():
        return {"status": "error", "message": "Invalid OTP."}

    def _update_password():
        user = db.query(models.User).filter(func.lower(models.User.email) == email_key).first()
        if not user:
            return False
        user.password_hash = get_password_hash(req.new_password)
        db.commit()
        return True

    updated = await run_in_threadpool(_update_password)
    if not updated:
        return {"status": "error", "message": "User not found."}

    del reset_otp_store[email_key]
    return {"status": "success", "message": "Password updated successfully."}

@app.post("/feedback/correct")
async def apply_correction(request: CorrectionRequest, bg_tasks: BackgroundTasks):
    doc_signature = hashlib.sha256(request.original_input.encode("utf-8")).hexdigest()
    
    telemetry = TelemetryEvent(
        event_id=str(uuid.uuid4()),
        timestamp=str(time.time()),
        document_signature=doc_signature,
        original_input=request.original_input,
        generated_output=request.bad_output,
        error_log=request.failure_reason,
        corrected_output=request.corrected_output,
        source="user_explicit_correction"
    )
    bg_tasks.add_task(TelemetryLogger.log_event, telemetry)
    if memory:
        bg_tasks.add_task(memory.record_correction, request.original_input, json.dumps(request.bad_output), request.failure_reason, json.dumps(request.corrected_output))
    
    return {"status": "Correction applied to memory and telemetry."}

ocr = None

def _get_ocr():
    global ocr
    if ocr is not None:
        return ocr

    preferred_engine = os.environ.get("OCR_ENGINE", "rapidocr").strip().lower()
    if preferred_engine != "paddleocr":
        try:
            from rapidocr_onnxruntime import RapidOCR
            ocr = ("rapidocr", RapidOCR())
            return ocr
        except Exception as e:
            print(f"Warning: RapidOCR init failed, falling back to PaddleOCR: {e}")

    try:
        # Skip slow remote model-hoster checks when models are already cached locally
        os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
        from paddleocr import PaddleOCR
        try:
            instance = PaddleOCR(
                use_doc_orientation_classify=False,
                use_doc_unwarping=False,
                use_textline_orientation=False,
                lang='en',
                text_det_limit_side_len=960,
                enable_mkldnn=False,
                text_recognition_batch_size=16,
            )
        except TypeError:
            instance = PaddleOCR(use_angle_cls=False, lang='en')
        ocr = ("paddleocr", instance)
    except Exception as e:
        print(f"Warning: Failed to initialize PaddleOCR: {e}")
    return ocr

def _load_and_resize_image(file_path, max_side=960):
    import cv2
    img = cv2.imread(file_path)
    if img is None:
        # Fallback to PIL for formats/paths cv2.imread might reject
        from PIL import Image
        import numpy as np
        with Image.open(file_path) as pil_img:
            img = cv2.cvtColor(np.array(pil_img.convert("RGB")), cv2.COLOR_RGB2BGR)
    h, w = img.shape[:2]
    longest = max(h, w)
    if longest > max_side:
        scale = max_side / float(longest)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img

def _extract_with_vision_ocr(file_path: str, custom_api_key: Optional[str] = None) -> str:
    key = (custom_api_key or api_key or "").strip()
    if not key:
        raise RuntimeError("No API key available for cloud Vision OCR.")

    from PIL import Image
    with Image.open(file_path) as pil_img:
        rgb = pil_img.convert("RGB")
        rgb.thumbnail((1152, 1152))
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=82, optimize=True)
        img_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    prompt_text = (
        "Extract and transcribe ALL visible text, tables, labels, numbers, and key-value fields "
        "from this image verbatim and clearly line by line. Preserve row/column structure using "
        "' | ' separators for tables. Output plain text only, with no commentary."
    )
    models_to_try = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash"]
    last_err = None
    for model_name in models_to_try:
        try:
            status_code, resp_text = _post_json_https(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={key}",
                {
                    "contents": [
                        {
                            "parts": [
                                {"text": prompt_text},
                                {"inlineData": {"mimeType": "image/jpeg", "data": img_b64}},
                            ]
                        }
                    ],
                    "generationConfig": {"temperature": 0.0},
                },
                headers={},
                timeout=18,
            )
            data = json.loads(resp_text)
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            if text and text.strip():
                return text.strip()
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Vision OCR failed: {last_err}")

def extract_from_image(file_path, custom_api_key: Optional[str] = None):
    t0 = time.time()
    preferred_engine = os.environ.get("OCR_ENGINE", "auto").strip().lower()

    # On cloud servers (e.g. Render 0.1 vCPU) or auto mode, use lightweight HTTPS Vision OCR first
    # so image extraction completes in ~2-5s without CPU/RAM bottlenecks, falling back to RapidOCR.
    if preferred_engine in ("auto", "vision") and (custom_api_key or api_key):
        try:
            print(f"Running fast Vision OCR on {os.path.basename(file_path)}...")
            text = _extract_with_vision_ocr(file_path, custom_api_key=custom_api_key)
            lines = [ln for ln in text.splitlines() if ln.strip()]
            print(f"Vision OCR finished in {time.time() - t0:.2f}s ({len(lines)} lines extracted).")
            return [{"page_number": 1, "text": text}]
        except Exception as e:
            print(f"Vision OCR unavailable, falling back to local OCR: {e}")

    ocr_entry = _get_ocr()
    if not ocr_entry:
        raise Exception("OCR engine not initialized.")
    engine_name, ocr_instance = ocr_entry
    print(f"Running {engine_name} on {os.path.basename(file_path)}...")

    extracted_text = []
    if engine_name == "rapidocr":
        img = _load_and_resize_image(file_path)
        result, _ = ocr_instance(img, use_cls=False)
        if result:
            for item in result:
                if isinstance(item, (list, tuple)) and len(item) >= 2 and item[1]:
                    extracted_text.append(str(item[1]))
    else:
        # PaddleOCR fallback / explicit mode
        img_input = file_path
        resized_temp = None
        try:
            img = _load_and_resize_image(file_path)
            import cv2
            with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as tmp:
                resized_temp = tmp.name
            cv2.imwrite(resized_temp, img)
            img_input = resized_temp
        except Exception:
            img_input = file_path

        try:
            result = ocr_instance.predict(img_input) if hasattr(ocr_instance, "predict") else ocr_instance.ocr(img_input)
            if result:
                for page_res in result:
                    if not page_res:
                        continue
                    if (isinstance(page_res, dict) or hasattr(page_res, "get")) and "rec_texts" in page_res:
                        texts = page_res.get("rec_texts") or []
                        extracted_text.extend(str(t) for t in texts if t)
                    elif isinstance(page_res, (list, tuple)):
                        for line in page_res:
                            if isinstance(line, (list, tuple)) and len(line) > 1 and isinstance(line[1], (list, tuple)):
                                extracted_text.append(str(line[1][0]))
        finally:
            if resized_temp and os.path.exists(resized_temp):
                try:
                    os.remove(resized_temp)
                except OSError:
                    pass

    print(f"{engine_name} finished in {time.time() - t0:.2f}s ({len(extracted_text)} lines extracted).")
    return [{"page_number": 1, "text": "\n".join(extracted_text)}]

def extract_from_pdf(file_path, custom_api_key: Optional[str] = None):
    doc = fitz.open(file_path)
    pages = []
    for i, page in enumerate(doc):
        text = page.get_text()
        if text.strip():
            pages.append({"page_number": i + 1, "text": text.strip()})
    
    if not pages:
        for i, page in enumerate(doc):
            pix = page.get_pixmap(dpi=150)
            with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
                tmp_png = tmp.name
            try:
                pix.save(tmp_png)
                ocr_pages = extract_from_image(tmp_png, custom_api_key=custom_api_key)
                page_text = "\n".join(p["text"] for p in ocr_pages if p.get("text"))
                if page_text.strip():
                    pages.append({"page_number": i + 1, "text": page_text.strip()})
            finally:
                if os.path.exists(tmp_png):
                    try:
                        os.remove(tmp_png)
                    except OSError:
                        pass
    return pages

def extract_from_docx(file_path):
    doc = docx.Document(file_path)
    lines = [para.text for para in doc.paragraphs if para.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            row_text = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_text:
                lines.append(" | ".join(row_text))
    return [{"page_number": 1, "text": "\n".join(lines)}]

def extract_from_excel(file_path):
    # Use nrows=50 to prevent loading massive spreadsheets into memory
    dfs = pd.read_excel(file_path, sheet_name=None, nrows=50)
    pages = []
    page_num = 1
    for sheet, df in dfs.items():
        text = f"--- Sheet: {sheet} ---\n{df.to_csv(index=False)}"
        pages.append({"page_number": page_num, "text": text})
        page_num += 1
    return pages

def extract_from_csv(file_path):
    with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
        # Prevent OOM by safely slicing only the first 50 lines from the iterator
        sample = "".join(list(islice(f, 50)))
        return [{"page_number": 1, "text": sample}]

def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        ip = forwarded.split(",")[0].strip()
    else:
        ip = (request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")).strip()
    return "127.0.0.1" if ip == "::1" else ip

async def _is_demo_ip_used(ip: str, db: Session) -> bool:
    if ip in demo_used_ips:
        return True
    try:
        existing = await run_in_threadpool(
            lambda: db.query(models.DemoUsage).filter(models.DemoUsage.ip_address == ip).first()
        )
        if existing:
            demo_used_ips.add(ip)
            return True
    except Exception as e:
        print(f"Demo IP lookup fallback to memory: {e}")
    return False

async def _record_demo_ip(ip: str, db: Session):
    demo_used_ips.add(ip)
    def _save():
        try:
            existing = db.query(models.DemoUsage).filter(models.DemoUsage.ip_address == ip).first()
            if not existing:
                db.add(models.DemoUsage(ip_address=ip))
                db.commit()
        except Exception as e:
            db.rollback()
            print(f"Failed to persist DemoUsage for {ip}: {e}")
    await run_in_threadpool(_save)

@app.get("/demo/status")
async def get_demo_status(request: Request, db: Session = Depends(database.get_db)):
    client_ip = _get_client_ip(request)
    used = await _is_demo_ip_used(client_ip, db)
    return {
        "status": "success",
        "ip": client_ip,
        "demo_used": used,
        "is_new_user": not used
    }

@app.post("/process-document")
async def process_document(
    request: Request,
    files: list[UploadFile] = File(...),
    predefinedSchema: Optional[str] = Form(None),
    customApiKey: Optional[str] = Form(None),
    isDemo: Optional[str] = Form(None),
    db: Session = Depends(database.get_db)
):
    demo_mode = bool(isDemo and isDemo.strip().lower() == "true")
    client_ip = _get_client_ip(request)
    if demo_mode and await _is_demo_ip_used(client_ip, db):
        return {
            "status": "error",
            "code": "DEMO_LIMIT_REACHED",
            "message": "Demo limit reached for your IP address. Please Sign Up or Log In to continue."
        }
    temp_files = []
    all_pages = []
    
    # Use securely generated temp files to prevent race conditions and path traversals
    input_json_file = tempfile.NamedTemporaryFile(delete=False, suffix=".json", mode="w", encoding="utf-8")
    output_json_file = tempfile.NamedTemporaryFile(delete=False, suffix=".json", mode="w+", encoding="utf-8")
    input_json_path = input_json_file.name
    output_json_path = output_json_file.name
    
    # Close immediately as they will be re-opened during processing
    input_json_file.close()
    output_json_file.close()
    
    try:
        page_offset = 0
        for file in files:
            ext = os.path.splitext(file.filename)[1].lower()
            temp_suffix = '.jpg' if ext == '.jfif' else ext
            with tempfile.NamedTemporaryFile(delete=False, suffix=temp_suffix) as temp_file:
                shutil.copyfileobj(file.file, temp_file)
                temp_file_path = temp_file.name
                temp_files.append(temp_file_path)
            
            pages = []
            
            if ext in ['.png', '.jpg', '.jpeg', '.bmp', '.jfif']:
                pages = await run_in_threadpool(extract_from_image, temp_file_path, customApiKey)
            elif ext == '.pdf':
                pages = await run_in_threadpool(extract_from_pdf, temp_file_path, customApiKey)
            elif ext in ['.doc', '.docx']:
                pages = await run_in_threadpool(extract_from_docx, temp_file_path)
            elif ext in ['.xls', '.xlsx']:
                pages = await run_in_threadpool(extract_from_excel, temp_file_path)
            elif ext in ['.csv', '.txt', '.json']:
                pages = await run_in_threadpool(extract_from_csv, temp_file_path)
            else:
                return {"status": "error", "message": f"Unsupported file type: {ext}"}
                
            for page in pages:
                page['page_number'] += page_offset
                all_pages.append(page)
            
            page_offset += len(pages)
            
        original_text = "\n".join([p["text"] for p in all_pages])
        
        # --- RETRIEVE DYNAMIC MEMORY ---
        t_mem = time.time()
        memory_prompt = ""
        if memory and original_text.strip():
            try:
                memory_prompt = await memory.retrieve_relevant_corrections(original_text)
            except Exception as e:
                print(f"Memory retrieval failed: {e}")
        print(f"Memory retrieval took {time.time() - t_mem:.2f}s")
                
        input_data = {"pages": all_pages}
        if predefinedSchema:
            input_data["predefined_schema"] = predefinedSchema
        if memory_prompt:
            input_data["dynamic_memory"] = memory_prompt
            
        with open(input_json_path, "w", encoding="utf-8") as f:
            json.dump(input_data, f)
            
        env = os.environ.copy()
        if customApiKey:
            env["VITE_GEMINI_API_KEY"] = customApiKey.strip()
            
        node_cmd = ["node", "../src/pipeline/cli.js", input_json_path, output_json_path]
        
        t_node = time.time()
        # Offload blocking subprocess to a thread pool to avoid starving the event loop
        result = await run_in_threadpool(
            subprocess.run,
            node_cmd,
            env=env,
            capture_output=True,
            text=True,
            timeout=180
        )
        print(f"Node AI pipeline took {time.time() - t_node:.2f}s (rc={result.returncode})")
        
        if result.returncode != 0:
            error_msg = result.stderr.strip() or result.stdout.strip()
            
            # Check if the Node script successfully wrote a structured error to the output file
            if os.path.exists(output_json_path) and os.path.getsize(output_json_path) > 0:
                try:
                    with open(output_json_path, "r", encoding="utf-8") as f:
                        err_obj = json.load(f)
                        if "error" in err_obj:
                            # Use the clean error message provided by Node
                            return {"status": "error", "message": err_obj["error"]}
                except Exception:
                    pass
            
            return {"status": "error", "message": f"Node pipeline execution failed: {error_msg}"}
            
        if not os.path.exists(output_json_path) or os.path.getsize(output_json_path) == 0:
            return {"status": "error", "message": "Node pipeline failed to generate output file."}
            
        with open(output_json_path, "r", encoding="utf-8") as f:
            pipeline_result = json.load(f)
            
        pipeline_result["original_input"] = original_text

        if demo_mode and pipeline_result.get("status") == "success":
            await _record_demo_ip(client_ip, db)

        return pipeline_result
        
    except HTTPException:
        raise
    except Exception as e:
        return {"status": "error", "message": str(e)}
        
    finally:
        for p in temp_files + [input_json_path, output_json_path]:
            if os.path.exists(p):
                try:
                    os.remove(p)
                except:
                    pass

