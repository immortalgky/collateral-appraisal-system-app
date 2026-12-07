import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import Input from '@/shared/components/Input';
import Button from '@/shared/components/Button';
import { useLookupBook } from '../api/blockUnitMaintenance';
import { lookupErrorText } from '../utils/lookupErrorText';

/** Entry: type a block book's appraisal number; only a Completed block book opens. */
const BlockUnitMaintenancePage = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('blockUnitMaintenance');
  const [number, setNumber] = useState('');
  const lookup = useLookupBook();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const appraisalNumber = number.trim();
    if (!appraisalNumber) return;
    lookup.mutate(appraisalNumber, {
      onSuccess: () =>
        navigate(`/standalone/block-unit-maintenance/${encodeURIComponent(appraisalNumber)}`),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="shrink-0">
        <h3 className="text-base font-semibold text-(--palette-ink)">{t('search.title')}</h3>
        <p className="text-xs text-(--palette-gray-500) mt-0.5">{t('search.subtitle')}</p>
      </div>

      <form onSubmit={submit} className="flex items-end gap-2">
        <div className="w-96">
          <Input
            label={t('search.label')}
            placeholder={t('search.placeholder')}
            value={number}
            onChange={e => {
              setNumber(e.target.value);
              if (lookup.isError) lookup.reset();
            }}
            leftIcon={<Icon style="solid" name="magnifying-glass" className="size-3.5" />}
          />
        </div>
        <Button type="submit" disabled={!number.trim()} isLoading={lookup.isPending}>
          {t('search.open')}
        </Button>
      </form>

      {lookup.isError && (
        <p role="alert" className="text-sm text-(--palette-danger)">
          {lookupErrorText(lookup.error, t)}
        </p>
      )}
    </div>
  );
};

export default BlockUnitMaintenancePage;
