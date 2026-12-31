FROM node:24-bookworm-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY public /app/public
COPY web ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY api/requirements.txt api/
RUN pip install --no-cache-dir -r api/requirements.txt
COPY api api
COPY ml ml
COPY data/morning.json data/
COPY alembic.ini .
COPY --from=web /app/web/dist web/dist
CMD ["python","-m","uvicorn","api.app.main:app","--host","0.0.0.0","--port","8000"]
