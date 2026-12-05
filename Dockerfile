FROM node:20-bookworm-slim

WORKDIR /app

# Install Python 3.11 + venv + OpenSSL (required by Prisma)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-venv \
    python3-pip \
    openssl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Python optimizer dependencies into /app/.venv
COPY optimizer/requirements.txt ./optimizer/requirements.txt
RUN python3 -m venv /app/.venv \
    && /app/.venv/bin/pip install --no-cache-dir --upgrade pip \
    && /app/.venv/bin/pip install --no-cache-dir -r optimizer/requirements.txt

# Install Node.js dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Copy Prisma schema and generate client
COPY prisma ./prisma
RUN npx prisma generate

# Copy application source
COPY . .

# Build Next.js app
ARG NEXT_PUBLIC_GA_ID=G-BE4PEYVJF8
ENV NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Ensure entrypoint is executable
RUN chmod +x /app/docker-entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV PYTHON_BIN=/app/.venv/bin/python
ENV DATABASE_URL=file:/app/data/sorveteria.db

EXPOSE 3000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
