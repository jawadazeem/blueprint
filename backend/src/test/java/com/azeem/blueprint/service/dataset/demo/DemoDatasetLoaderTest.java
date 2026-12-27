/*
 * (C) Copyright 2026 Jawad Azeem
 * Apache 2.0 License
 */

package com.azeem.blueprint.service.dataset.demo;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

import com.azeem.blueprint.entity.AppUserEntity;
import com.azeem.blueprint.entity.DatasetEntity;
import com.azeem.blueprint.repository.BillingRecordRepository;
import com.azeem.blueprint.repository.dataset.DatasetRepository;
import com.azeem.blueprint.service.appuser.AppUserService;
import com.azeem.blueprint.service.billing.BillingIngestionService;
import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DemoDatasetLoaderTest {

  @Mock private BillingIngestionService billingIngestionService;
  @Mock private BillingRecordRepository billingRecordRepository;
  @Mock private DatasetRepository datasetRepository;
  @Mock private AppUserService appUserService;

  @InjectMocks private DemoDatasetLoader loader;

  @Test
  void shouldLoadAllDemoDataWhenNoRecordsExist() {
    when(billingRecordRepository.countByDatasetIdIn(anyCollection())).thenReturn(0L);
    when(appUserService.findOrCreateGuest(any(UUID.class))).thenReturn(new AppUserEntity());
    when(datasetRepository.findById(any(UUID.class))).thenReturn(Optional.empty());

    loader.loadDemoData();

    verify(billingRecordRepository).countByDatasetIdIn(anyCollection());
    verify(appUserService).findOrCreateGuest(any(UUID.class));
    verify(billingIngestionService, times(4)).ingestData(any(UUID.class), any(InputStream.class));
    verify(datasetRepository, times(4)).save(any(DatasetEntity.class));
  }

  @Test
  void shouldNotLoadDemoDataWhenAlreadyLoaded() {
    when(billingRecordRepository.countByDatasetIdIn(anyCollection())).thenReturn(1L);
    when(datasetRepository.findById(any(UUID.class))).thenReturn(Optional.of(demoDataset()));

    loader.loadDemoData();

    verify(billingRecordRepository).countByDatasetIdIn(anyCollection());
    verifyNoInteractions(billingIngestionService);
    verify(datasetRepository, times(4)).save(any(DatasetEntity.class));
    verifyNoInteractions(appUserService);
  }

  @Test
  void shouldMarkDatasetFailedWhenIngestionThrows() {
    when(billingRecordRepository.countByDatasetIdIn(anyCollection())).thenReturn(0L);
    when(appUserService.findOrCreateGuest(any(UUID.class))).thenReturn(new AppUserEntity());
    DatasetEntity dataset = demoDataset();
    when(datasetRepository.findById(any(UUID.class))).thenReturn(Optional.of(dataset));

    doThrow(new RuntimeException("ingestion failure"))
        .when(billingIngestionService)
        .ingestData(any(UUID.class), any(InputStream.class));

    org.assertj.core.api.Assertions.assertThatThrownBy(loader::loadDemoData)
        .isInstanceOf(RuntimeException.class)
        .hasMessage("ingestion failure");

    verify(datasetRepository, times(5)).save(dataset);
    org.assertj.core.api.Assertions.assertThat(dataset.getStatus()).isEqualTo("FAILED");
  }

  private DatasetEntity demoDataset() {
    DatasetEntity dataset = new DatasetEntity();
    dataset.setId(new UUID(0L, 0L));
    dataset.setBillingPeriod("dummy-data");
    dataset.setSourceFilename("dummy-data.csv");
    dataset.setStatus("LOADING");
    return dataset;
  }
}
