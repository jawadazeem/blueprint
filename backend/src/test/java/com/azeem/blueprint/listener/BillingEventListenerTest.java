/*
 * (C) Copyright 2026 Jawad Azeem
 * Apache 2.0 License
 */

package com.azeem.blueprint.listener;

import static org.mockito.Mockito.verifyNoInteractions;

import com.azeem.blueprint.repository.dataset.DatasetRepository;
import com.azeem.blueprint.service.alarm.AlarmService;
import com.azeem.blueprint.service.billing.BillingIngestionService;
import com.azeem.blueprint.service.billing.BillingS3Service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BillingEventListenerTest {

  @Mock private BillingS3Service s3Service;
  @Mock private BillingIngestionService ingestionService;
  @Mock private AlarmService alarmService;
  @Mock private DatasetRepository datasetRepository;

  @Test
  void ignoresPdfReportObjects() {
    BillingEventListener listener =
        new BillingEventListener(
            s3Service, ingestionService, alarmService, datasetRepository, new ObjectMapper());

    listener.onS3Event(
        """
        {"Records":[{"s3":{"bucket":{"name":"cloud-billing"},"object":{"key":"00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000003/reports/2026-11-report.pdf"}}}]}
        """);

    verifyNoInteractions(s3Service, ingestionService, datasetRepository);
  }
}
