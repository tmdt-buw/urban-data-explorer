FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM python:3.12-alpine
WORKDIR /app/transformer
COPY transformer/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && adduser -D -u 1000 app
COPY transformer/ ./
COPY --from=build /app/dist /app/dist
RUN chmod -R a=rX /app/dist
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 STATIC_ROOT=/app/dist
USER app
EXPOSE 5173
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5173/urban-data-explorer/api/health',timeout=4)"
CMD ["gunicorn", "--bind", "0.0.0.0:5173", "--workers", "1", "--threads", "4", "--timeout", "120", "--worker-tmp-dir", "/tmp", "service:application"]
