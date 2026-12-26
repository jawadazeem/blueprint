# Blueprint: AI-Powered Multi-Cloud FinOps Platform

### Author: Jawad Azeem

Blueprint is a microservices-based cloud billing intelligence platform that combines autonomous AI agents, machine learning forecasting, and automated anomaly detection to turn raw multi-cloud cost data into actionable insights.

### Live API: https://blueprint.jawadazeem.com

---

## Architecture

![Blueprint Architecture](docs/assets/architecture.svg)

Blueprint is hosted on AWS and available at [blueprint.jawadazeem.com](https://blueprint.jawadazeem.com). The Spring Boot application runs on ECS; billing storage and ingestion use S3, SQS, and RDS. Prediction and audit workloads run as AWS Lambda functions. Public access is routed through Cloudflare Tunnel.

| Service | Stack | Purpose |
|---------|-------|---------|
| **Monolith** | Java 25, Spring Boot 3.5, PostgreSQL · AWS ECS | ETL pipeline, REST API, Trace AI Agent |
| **Prediction** | Python, scikit-learn · AWS Lambda | Linear regression cost forecasting |
| **Audit** | Python, Pydantic · AWS Lambda | Duplicate charge and anomaly detection |
| **Notification** | TypeScript, Express, MongoDB | Alarm delivery via SES and Slack |

## AI & ML Capabilities

- **Trace AI Agent** — Natural language to validated PostgreSQL via Google Gemini. Generates, validates (JSQLParser), executes read-only queries, and returns plain-English answers.
- **Predictive Forecasting** — scikit-learn LinearRegression trained on historical billing periods to project future cloud spend.
- **Audit Engine** — Automated detection of duplicate charges and billing anomalies across multi-cloud datasets.
- **Organization Context (RAG)** — PGVector embeddings over uploaded contracts, policies, and ownership documents. Trace grounds its answers in organization-specific knowledge.

## Cloud & Infrastructure

- **AWS hosting**: The live platform is hosted on AWS, with ECS for the core application, RDS for PostgreSQL, S3 for file storage, SQS for event-driven ingestion, and Lambda for prediction and audit workloads.
- **LocalStack**: Emulates AWS services for local development; it is not the production AWS deployment.
- **Cloudflare Tunnel**: Secure routing to the deployment without exposing ports
- **GitHub Actions**: CI/CD pipeline — builds Docker images and deploys to ECS on push to main
- **Liquibase**: Database schema migrations with full version control

## Getting Started

Run the local development stack from the repository root with Docker Compose. It builds and starts the application, databases, LocalStack, and supporting services.

Create a root `.env` file with the values needed by Compose:

```dotenv
DB_USERNAME=billing_app
DB_PASSWORD=replace-with-a-local-password
KC_DB_USER=keycloak
KC_DB_PASSWORD=replace-with-a-local-password
KC_USERNAME=admin
KC_PASSWORD=replace-with-a-local-password
```

Add `GOOGLE_GENAI_API_KEY` and `GOOGLE_PROJECT_ID` to enable Trace with Gemini.

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f app
```

The application is available at `http://localhost:8080`, Keycloak at `http://localhost:8081`, and the documentation site at `http://localhost:3000`. Stop the stack with `docker compose down`.

For backend-only development and tests, run `mvn test` from `backend/`.

Version: **v2.0.0**
