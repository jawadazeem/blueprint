FROM public.ecr.aws/lambda/python:3.12 AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR ${LAMBDA_TASK_ROOT}

COPY requirements.txt ./
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY engine.py app.py lambda_handler.py ./

# Default for AWS Lambda container images
CMD ["lambda_handler.handler"]