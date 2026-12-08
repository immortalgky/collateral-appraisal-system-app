import { useTranslation } from 'react-i18next';

/**
 * A unit's floor name, with a small "Calc. floor N" line under it when the name differs from the
 * level the price is calculated from ("12A" counted as 13). Shared by the unit price table and the
 * added-units table, so a mistyped level shows before it is confirmed. Renders nothing without a
 * name: each caller picks its own placeholder.
 */
export default function FloorName({
  floorNumber,
  floorLevel,
}: {
  floorNumber?: string | null;
  floorLevel?: number | null;
}) {
  const { t } = useTranslation('blockProject');
  if (!floorNumber) return null;
  const differs = floorLevel != null && floorNumber !== String(floorLevel);
  return (
    <>
      {floorNumber}
      {differs && (
        <div className="text-xs font-normal text-(--palette-primary-text)">
          {t('unitPrice.cols.calcFloor', { level: floorLevel })}
        </div>
      )}
    </>
  );
}
