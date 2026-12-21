FROM python:3.12-slim
WORKDIR /study
COPY pilot/requirements.txt /tmp/dependencies.txt
RUN --mount=type=secret,id=pip_ca \
    if [ -f /run/secrets/pip_ca ]; then export PIP_CERT=/run/secrets/pip_ca; fi; \
    pip install --no-cache-dir -r /tmp/dependencies.txt
COPY --chown=10001:10001 research/src ./src
COPY --chown=10001:10001 research/models/risk_*.joblib ./models/
COPY --chown=10001:10001 pilot ./pilot
RUN mkdir /records && chown -R 10001:10001 /records
USER 10001:10001
ENV STUDY_PILOT_DB=/records/pilot.sqlite3
CMD ["python", "-m", "uvicorn", "pilot.server:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
