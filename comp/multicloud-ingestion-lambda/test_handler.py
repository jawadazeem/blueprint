import csv
import io
import json

import handler

AWS_CSV = (
    "lineItem/UsageAccountId,lineItem/ResourceId,bill/BillingPeriodStartDate,"
    "lineItem/UsageAmount_ComputeHours,lineItem/UsageAmount_StorageGB,"
    "lineItem/UsageAmount_APIRequests,lineItem/UnblendedCost,"
    "product/ProductName,lineItem/LineItemDescription\n"
    "123456789012,i-abc123,2026-06-01,10,50.5,1000.0,42.75,Amazon EC2,On-Demand\n"
).encode("utf-8-sig")

AZURE_CSV = (
    "SubscriptionName,ResourceId,BillingMonth,Quantity_Compute,"
    "Quantity_Storage,Quantity_API,CostInBillingCurrency,"
    "ConsumedService,MeterName\n"
    "sub-prod,/subscriptions/vm-1,2026-06,,,25,19.5,Microsoft.Compute,D2s v3\n"
).encode("utf-8")

GCP_CSV = (
    "project.id,resource.name,usage_start_time,usage.amount_compute,"
    "usage.amount_storage,usage.amount_api,cost,"
    "service.description,sku.description\n"
    "proj-1,vm-gcp-1,2026-06-01T00:00:00Z,4,10,5,12.0,Compute Engine,N1 Core\n"
).encode("utf-8")


class FakeBody:
    def __init__(self, data: bytes):
        self._data = data

    def read(self) -> bytes:
        return self._data


class FakeS3Client:
    def __init__(self, objects=None):
        self.objects = objects or {}
        self.puts = []

    def get_object(self, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise RuntimeError(f"NoSuchKey: {Bucket}/{Key}")
        return {"Body": FakeBody(self.objects[(Bucket, Key)])}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.puts.append(
            {
                "Bucket": Bucket,
                "Key": Key,
                "Body": Body,
                "ContentType": ContentType,
            }
        )


def test_handler_empty_event_returns_zero():
    assert handler.handler({}, None) == {"processed": 0}
    assert handler.handler({"detail": json.dumps({"requests": []})}, None) == {
        "processed": 0
    }


def test_handler_groups_normalizes_and_writes_csv(monkeypatch):
    source_s3 = FakeS3Client({("custom-aws", "report.csv"): AWS_CSV})
    target_s3 = FakeS3Client()

    def fake_s3_client(endpoint_url):
        if endpoint_url == handler.DEMO_AWS_ENDPOINT_URL:
            return source_s3
        return target_s3

    def fake_http_get(url):
        if "azure" in url:
            return AZURE_CSV
        if "alt=media" in url:
            raise RuntimeError("JSON API unavailable")
        return GCP_CSV

    monkeypatch.setattr(handler, "_s3_client", fake_s3_client)
    monkeypatch.setattr(handler, "_http_get", fake_http_get)

    event = {
        "detail": json.dumps(
            {
                "requests": [
                    {
                        "id": "req-aws",
                        "provider": "aws",
                        "clientBucketName": "custom-aws",
                        "sourceObjectKey": "report.csv",
                        "ownerBlueprintBucketKey": "cloud-billing/tenant-a/",
                    },
                    {
                        "id": "req-azure",
                        "provider": "AZURE",
                        "credentials": {"blobName": "azure.csv"},
                        "ownerBlueprintBucketKey": "tenant-a",
                    },
                    {
                        "id": "req-gcp",
                        "provider": "GCP",
                        "credentials": {"objectKey": "gcp.csv"},
                        "ownerBlueprintBucketKey": "tenant-a",
                    },
                ]
            }
        )
    }

    result = handler.handler(event, None)

    assert result["processed"] == 3
    assert result["failures"] == []
    assert len(result["objects"]) == 1
    assert result["objects"][0].startswith(
        f"s3://{handler.BILLING_BUCKET}/tenant-a/cloud-connection-sync-"
    )

    assert len(target_s3.puts) == 1
    put = target_s3.puts[0]
    assert put["Bucket"] == handler.BILLING_BUCKET
    assert put["ContentType"] == "text/csv"

    rows = list(csv.reader(io.StringIO(put["Body"].decode("utf-8"))))
    assert rows[0] == handler.BLUEPRINT_HEADER
    assert rows[1] == [
        "123456789012",
        "i-abc123",
        "AWS",
        "2026-06-01",
        "10.0",
        "50.5",
        "1000",
        "42.75",
        "Amazon EC2",
        "On-Demand",
    ]
    assert rows[2] == [
        "sub-prod",
        "/subscriptions/vm-1",
        "AZURE",
        "2026-06",
        "0.0",
        "0.0",
        "25",
        "19.5",
        "Microsoft.Compute",
        "D2s v3",
    ]
    assert rows[3] == [
        "proj-1",
        "vm-gcp-1",
        "GCP",
        "2026-06-01T00:00:00Z",
        "4.0",
        "10.0",
        "5",
        "12.0",
        "Compute Engine",
        "N1 Core",
    ]


def test_handler_falls_back_to_demo_bucket_and_records_failures(monkeypatch):
    source_s3 = FakeS3Client(
        {(handler.DEMO_SOURCE_BUCKET, handler.DEMO_SOURCE_OBJECT_KEY): AWS_CSV}
    )
    target_s3 = FakeS3Client()

    monkeypatch.setattr(
        handler,
        "_s3_client",
        lambda endpoint_url: source_s3
        if endpoint_url == handler.DEMO_AWS_ENDPOINT_URL
        else target_s3,
    )

    event = {
        "detail": [
            {
                "id": "req-fallback",
                "provider": "AWS",
                "clientBucketName": "missing-client-bucket",
                "ownerBlueprintBucketKey": "tenant-b",
            },
            {
                "id": "req-bad-provider",
                "provider": "ORACLE",
                "ownerBlueprintBucketKey": "tenant-b",
            },
        ]
    }

    result = handler.handler(event, None)

    assert result["processed"] == 2
    assert len(result["objects"]) == 1
    assert len(result["failures"]) == 1
    assert result["failures"][0]["id"] == "req-bad-provider"
    assert result["failures"][0]["provider"] == "ORACLE"
    assert "Unsupported cloud provider" in result["failures"][0]["error"]
