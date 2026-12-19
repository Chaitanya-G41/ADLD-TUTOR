FROM python:3.13-slim
WORKDIR /app
COPY apps/api/requirements.txt requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/api /app/apps/api
COPY packages/engines-py /app/packages/engines-py
COPY content/seed /app/content/seed
WORKDIR /app/apps/api
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
