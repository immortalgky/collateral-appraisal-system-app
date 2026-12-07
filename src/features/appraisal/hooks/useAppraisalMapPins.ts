import { useMemo } from 'react';
import { useGetAppraisalMapPins } from '../api/marketComparable';
import type {
  AppraisalPinDto,
  MarketComparablePinDto,
} from '@/features/common/historySearch/types';

export function useAppraisalMapPins(appraisalId: string | undefined, enabled: boolean) {
  const { data: mapPinsData } = useGetAppraisalMapPins(enabled ? appraisalId : undefined);

  // Map the API shapes to the history-search DTOs (pad missing fields with null).
  // appraisalId is set to the current page's appraisalId so PinDetailDrawer can
  // look up appraisal data correctly. appraisalPropertyId is used as the React key
  // via the per-property lat/lon uniqueness — it's not stored in the DTO shape.
  const appraisingCollateralPins = useMemo<AppraisalPinDto[]>(
    () =>
      (mapPinsData?.collateral ?? []).map(c => ({
        appraisalId: appraisalId ?? '',
        appraisalNumber: null,
        lat: c.lat,
        lon: c.lon,
        propertyType: c.propertyType,
        buildingType: null,
        appraisedValue: null,
        appraisedDate: null,
        distanceKm: null,
        province: c.province,
        district: c.district,
        subDistrict: c.subDistrict,
        customerName: null,
      })),
    [mapPinsData, appraisalId],
  );

  const appraisingMcPins = useMemo<MarketComparablePinDto[]>(
    () =>
      (mapPinsData?.marketComparables ?? []).map(m => ({
        marketComparableId: m.marketComparableId,
        lat: m.lat,
        lon: m.lon,
        propertyType: m.propertyType,
        surveyName: m.surveyName,
        infoDateTime: m.infoDateTime,
        offerPrice: m.offerPrice,
        salePrice: m.salePrice,
        distanceKm: null,
        appraisalNumber: null,
        customerName: null,
        appraisalDate: null,
      })),
    [mapPinsData],
  );

  // Center the map on the first collateral pin if available.
  const first = appraisingCollateralPins[0];
  const initialCenter = useMemo(
    () => (first ? { lat: first.lat, lon: first.lon } : undefined),
    [first],
  );

  return { appraisingCollateralPins, appraisingMcPins, initialCenter };
}
