FROM python:3.10-slim

# System libraries needed for OpenCV, RapidOCR/ONNX, and Node.js installation
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    build-essential \
    python3 \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python backend dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Install Node.js pipeline dependencies (including Linux sqlite3)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy backend and pipeline source
COPY server/ ./server/
COPY src/ ./src/
COPY models.json ./

WORKDIR /app/server

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
