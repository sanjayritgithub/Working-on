FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home seatverse && mkdir /data && chown seatverse /data
COPY *.py ./
COPY static ./static
ENV SV_BIND=0.0.0.0 SEAT_DB=/data/seatverse.db PYTHONDONTWRITEBYTECODE=1
USER seatverse
VOLUME ["/data"]
CMD ["python","app.py"]
