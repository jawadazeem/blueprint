from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import math
from typing import Iterable, List, Optional
from pydantic import BaseModel

_CENT = Decimal("0.01")
_MAX_RECORDS = 10_000
_PROVIDER_ALIASES = {
    "amazon web services": "aws",
    "amazon": "aws",
    "aws": "aws",
    "google cloud": "gcp",
    "google cloud platform": "gcp",
    "gcp": "gcp",
    "microsoft azure": "azure",
    "azure": "azure",
}


class BillingRecord(BaseModel):
    serviceName: Optional[str] = None
    cloudProvider: Optional[str] = None
    totalCharge: float
    accountName: Optional[str] = None
    resourceId: Optional[str] = None
    billingPeriod: Optional[str] = None
    description: Optional[str] = None


class AuditRequest(BaseModel):
    records: List[BillingRecord]


class DuplicateDetail(BaseModel):
    serviceName: Optional[str] = None
    cloudProvider: Optional[str] = None
    totalCharge: float
    accountName: Optional[str] = None
    count: int


class AuditFinding(BaseModel):
    type: str
    severity: str
    description: str
    duplicates: List[DuplicateDetail]


class AuditResponse(BaseModel):
    findings: List[AuditFinding]
    totalRecordsScanned: int


def _norm_text(value: Optional[str]) -> str:
    if not value:
        return ""
    return " ".join(value.strip().lower().split())


def _norm_provider(value: Optional[str]) -> str:
    norm = _norm_text(value)
    return _PROVIDER_ALIASES.get(norm, norm)


def _quantize_charge(amount: float) -> Decimal:
    if not isinstance(amount, (int, float)) or isinstance(amount, bool) or not math.isfinite(amount):
        raise ValueError("totalCharge must be a finite number.")
    try:
        dec = Decimal(str(amount))
    except InvalidOperation as exc:
        raise ValueError("Invalid totalCharge value.") from exc
    return dec.quantize(_CENT, rounding=ROUND_HALF_UP)


def run_audit_engine(records: Iterable[BillingRecord]) -> AuditResponse:
    items = list(records)
    if not items:
        raise ValueError("No records provided for audit.")
    if len(items) > _MAX_RECORDS:
        raise ValueError(f"Batch exceeds maximum allowed size of {_MAX_RECORDS} records.")

    buckets: dict[tuple[str, str, Decimal, str], list[BillingRecord]] = defaultdict(list)

    for record in items:
        charge = _quantize_charge(record.totalCharge)
        if charge <= Decimal("0.00"):
            continue
        key = (
            _norm_text(record.serviceName),
            _norm_provider(record.cloudProvider),
            charge,
            _norm_text(record.accountName),
        )
        buckets[key].append(record)

    duplicates: list[tuple[Decimal, DuplicateDetail]] = []
    total_excess = Decimal("0.00")

    for (_, _, charge, _), group in buckets.items():
        count = len(group)
        if count <= 1:
            continue
        first = group[0]
        excess = charge * (count - 1)
        total_excess += excess
        duplicates.append((
            excess,
            DuplicateDetail(
                serviceName=(first.serviceName or "").strip() or None,
                cloudProvider=(first.cloudProvider or "").strip() or None,
                totalCharge=float(charge),
                accountName=(first.accountName or "").strip() or None,
                count=count,
            ),
        ))

    duplicates.sort(key=lambda item: (-item[0], item[1].serviceName or "", item[1].accountName or ""))
    details = [detail for _, detail in duplicates]

    findings: list[AuditFinding] = []
    if details:
        findings.append(
            AuditFinding(
                type="DUPLICATE_CHARGE",
                severity="HIGH",
                description=(
                    f"Found {len(details)} group(s) of duplicate charges "
                    f"totaling ${total_excess:,.2f} in excess billing."
                ),
                duplicates=details,
            )
        )

    return AuditResponse(findings=findings, totalRecordsScanned=len(items))