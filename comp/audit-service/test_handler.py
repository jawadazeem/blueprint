from fastapi.testclient import TestClient
from app import app

client = TestClient(app)


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_audit_empty_records_returns_400():
    response = client.post("/audit", json={"records": []})
    assert response.status_code == 400
    assert response.json()["detail"] == "No records provided for audit."


def test_audit_no_duplicates():
    payload = {
        "records": [
            {
                "serviceName": "Amazon EC2",
                "cloudProvider": "AWS",
                "totalCharge": 100.0,
                "accountName": "prod",
            },
            {
                "serviceName": "Amazon S3",
                "cloudProvider": "AWS",
                "totalCharge": 25.0,
                "accountName": "prod",
            },
        ]
    }
    response = client.post("/audit", json=payload)
    assert response.status_code == 200
    assert response.json() == {
        "findings": [],
        "totalRecordsScanned": 2,
    }


def test_audit_detects_duplicates():
    payload = {
        "records": [
            {
                "serviceName": "Amazon EC2",
                "cloudProvider": "AWS",
                "totalCharge": 50.0,
                "accountName": "prod",
                "resourceId": "i-111",
            },
            {
                "serviceName": "Amazon EC2",
                "cloudProvider": "AWS",
                "totalCharge": 50.0,
                "accountName": "prod",
                "resourceId": "i-222",
            },
            {
                "serviceName": "Amazon EC2",
                "cloudProvider": "AWS",
                "totalCharge": 50.0,
                "accountName": "prod",
                "resourceId": "i-333",
            },
        ]
    }
    response = client.post("/audit", json=payload)
    assert response.status_code == 200

    data = response.json()
    assert data["totalRecordsScanned"] == 3
    assert len(data["findings"]) == 1

    finding = data["findings"][0]
    assert finding["type"] == "DUPLICATE_CHARGE"
    assert finding["severity"] == "HIGH"
    assert "$100.00" in finding["description"]
    assert finding["duplicates"] == [
        {
            "serviceName": "Amazon EC2",
            "cloudProvider": "AWS",
            "totalCharge": 50.0,
            "accountName": "prod",
            "count": 3,
        }
    ]
