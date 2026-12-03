import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import Textarea from '@/shared/components/inputs/Textarea';
import { REQUIRED_MARK } from '@/shared/components/inputs/controlStyles';
import { formatNumber } from '@/shared/utils/formatUtils';
import type { ApprovalTierCriterion } from '../../api/decisionSummary';
import {
  APPROVAL_TIERS,
  type ApprovalTier,
  TIER_COMMITTEE_CODE,
  TIER_REASON_MAX_LENGTH,
} from './decisionHelpers';

const TIER_GROUP_NAME = 'approval-tier';

// Typed keys, not template strings: a number interpolated into a key is not in the typed union.
const TIER_LABEL_KEY = {
  1: 'approvalListSection.tierLabels.1',
  2: 'approvalListSection.tierLabels.2',
  3: 'approvalListSection.tierLabels.3',
} as const;
const TIER_BAND_KEY = {
  1: 'decision.approvalTier.bands.1',
  2: 'decision.approvalTier.bands.2',
  3: 'decision.approvalTier.bands.3',
} as const;

const PILL_CLASS = {
  below: 'bg-(--palette-surface-3) text-(--palette-ink-3)',
  criterion: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300',
  above: 'bg-(--palette-surface-3) text-(--palette-ink-3)',
  meeting: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
} as const;

interface ApprovalTierPickerProps {
  criterion: ApprovalTierCriterion;
  /** The effective tier: never below the criterion. */
  tier: ApprovalTier;
  onTierChange: (tier: ApprovalTier) => void;
  reason: string;
  onReasonChange: (reason: string) => void;
}

/** The verifier's approval tier: three cards, those below the value's criterion disabled; a pick
 *  above it asks for a reason. Native radios in one group, so the arrow keys walk the cards. */
const ApprovalTierPicker = ({
  criterion,
  tier,
  onTierChange,
  reason,
  onReasonChange,
}: ApprovalTierPickerProps) => {
  const { t } = useTranslation('appraisal');
  const crit = criterion.criterionTier;
  const isOverride = tier > crit;

  const valueLabelKey =
    criterion.valueField === 'appraisalValue' || criterion.valueField === 'facilityLimit'
      ? criterion.valueField
      : 'other';
  const hintArgs = {
    label: t(`decision.approvalTier.valueLabels.${valueLabelKey}`),
    value: criterion.appraisalValue != null ? formatNumber(criterion.appraisalValue, 2) : '',
    tier: crit,
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <div id="approval-tier-label" className="dz-kicker">
          {t('decision.approvalTier.label')}
          <span className={REQUIRED_MARK}>*</span>
        </div>
        <span className="dz-hint text-xs">
          {criterion.appraisalValue != null
            ? t('decision.approvalTier.hint', hintArgs)
            : t('decision.approvalTier.hintNoValue', hintArgs)}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-required="true"
        aria-labelledby="approval-tier-label"
        className="dz-tiers"
      >
        {APPROVAL_TIERS.map(n => {
          const isBelow = n < crit;
          const pill = isBelow ? 'below' : n === crit ? 'criterion' : n === 3 ? 'meeting' : 'above';
          return (
            <label
              key={n}
              className={clsx(
                'dz-tier',
                n === 3 ? 'dz-tone-M' : 'dz-tone-F',
                isBelow && 'dz-tier-off',
              )}
            >
              <input
                type="radio"
                name={TIER_GROUP_NAME}
                value={n}
                checked={tier === n}
                disabled={isBelow}
                onChange={() => onTierChange(n)}
                // Inside the page's <form>: Enter must not trigger its implicit submit.
                onKeyDown={e => e.key === 'Enter' && e.preventDefault()}
                className="dz-tile-input"
              />
              <span className="flex items-center gap-1.5">
                <span className="dz-tier-no">{t(TIER_LABEL_KEY[n])}</span>
                <span
                  className={clsx(
                    'inline-flex items-center whitespace-nowrap rounded-full px-2 py-px text-xs font-semibold',
                    PILL_CLASS[pill],
                  )}
                >
                  {t(`decision.approvalTier.pills.${pill}`)}
                </span>
              </span>
              <span className="text-sm font-semibold">
                {t(`approvalListSection.committeeCodeLabels.${TIER_COMMITTEE_CODE[n]}`)}
              </span>
              <span className="text-xs text-(--palette-ink-3)">{t(TIER_BAND_KEY[n])}</span>
            </label>
          );
        })}
      </div>

      {isOverride && (
        <div className="pt-1">
          <Textarea
            label={t('decision.approvalTier.reasonLabel')}
            required
            value={reason}
            onChange={e => onReasonChange(e.target.value)}
            placeholder={t('decision.approvalTier.reasonPlaceholder')}
            helperText={
              tier === 3
                ? t('decision.approvalTier.noteMeeting')
                : t('decision.approvalTier.noteCommittee', { tier, criterion: crit })
            }
            maxLength={TIER_REASON_MAX_LENGTH}
          />
        </div>
      )}
    </div>
  );
};

export default ApprovalTierPicker;
